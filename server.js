require("dotenv").config();
const express = require("express");
const Database = require("better-sqlite3");
const {Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder} = require("discord.js");
const path = require("path");

const app = express();
const db = new Database(process.env.DB_PATH || "data.sqlite");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS gamemodes(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY AUTOINCREMENT,discord_id TEXT UNIQUE,username TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS ranks(id INTEGER PRIMARY KEY AUTOINCREMENT,player_id INTEGER NOT NULL,gamemode_id INTEGER NOT NULL,tier TEXT NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(player_id,gamemode_id),FOREIGN KEY(player_id) REFERENCES players(id),FOREIGN KEY(gamemode_id) REFERENCES gamemodes(id));
CREATE TABLE IF NOT EXISTS tests(id INTEGER PRIMARY KEY AUTOINCREMENT,player_id INTEGER NOT NULL,gamemode_id INTEGER NOT NULL,result TEXT NOT NULL,tester TEXT NOT NULL,notes TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(player_id) REFERENCES players(id),FOREIGN KEY(gamemode_id) REFERENCES gamemodes(id));
`);
const TIERS = [];
for (let n=1;n<=6;n++) TIERS.push("HT"+n,"MT"+n,"LT"+n);
const DEFAULT_MODES = ["Sword","Axe","Crystal","Pot","UHC","SMP","Mace","Spear Mace"];
for (const name of DEFAULT_MODES) db.prepare("INSERT OR IGNORE INTO gamemodes(name) VALUES(?)").run(name);

const getMode = db.prepare("SELECT * FROM gamemodes WHERE name=? COLLATE NOCASE");
const getPlayerByDiscord = db.prepare("SELECT * FROM players WHERE discord_id=?");
const savePlayer = db.prepare(`INSERT INTO players(discord_id,username) VALUES(@discord_id,@username)
ON CONFLICT(discord_id) DO UPDATE SET username=excluded.username`);
const saveRank = db.prepare(`INSERT INTO ranks(player_id,gamemode_id,tier) VALUES(?,?,?)
ON CONFLICT(player_id,gamemode_id) DO UPDATE SET tier=excluded.tier,updated_at=CURRENT_TIMESTAMP`);
function ensurePlayer(discordId, username) {
  savePlayer.run({discord_id:String(discordId),username:String(username).slice(0,32)});
  return getPlayerByDiscord.get(String(discordId));
}
function requireAdmin(req,res,next) {
  const secret=process.env.ADMIN_KEY;
  if (!secret || secret==="replace-with-a-long-random-secret" || req.get("x-admin-key")!==secret)
    return res.status(401).json({error:"Admin key is not configured or is incorrect."});
  next();
}
function listPlayers() {
  return db.prepare(`SELECT p.id,p.discord_id,p.username,
    COALESCE(json_group_object(g.name,r.tier) FILTER(WHERE g.name IS NOT NULL),'{}') ranks
    FROM players p LEFT JOIN ranks r ON r.player_id=p.id
    LEFT JOIN gamemodes g ON g.id=r.gamemode_id GROUP BY p.id ORDER BY p.username COLLATE NOCASE`)
    .all().map(p=>({...p,ranks:JSON.parse(p.ranks||"{}")}));
}
app.use(express.json());
app.use(express.static(path.join(__dirname,"public")));
app.get("/api/data",(req,res)=>{
  res.json({name:"ion Tier's",tiers:TIERS,gamemodes:db.prepare("SELECT name FROM gamemodes ORDER BY name").all().map(x=>x.name),players:listPlayers()});
});
app.get("/api/leaderboard/:mode",(req,res)=>{
  const mode=getMode.get(req.params.mode);
  if(!mode)return res.status(404).json({error:"Gamemode not found"});
  const rows=db.prepare(`SELECT p.username,p.discord_id,r.tier FROM ranks r JOIN players p ON p.id=r.player_id
    WHERE r.gamemode_id=? ORDER BY CASE r.tier ${TIERS.map((t,i)=>"WHEN '"+t+"' THEN "+(i+1)).join(" ")} ELSE 999 END,p.username COLLATE NOCASE`).all(mode.id);
  res.json(rows);
});
app.get("/api/player/:name",(req,res)=>{
  const p=db.prepare("SELECT * FROM players WHERE username=? COLLATE NOCASE").get(req.params.name);
  if(!p)return res.status(404).json({error:"Player not found"});
  const ranks=db.prepare("SELECT g.name gamemode,r.tier,r.updated_at FROM ranks r JOIN gamemodes g ON g.id=r.gamemode_id WHERE r.player_id=? ORDER BY g.name").all(p.id);
  const tests=db.prepare("SELECT g.name gamemode,t.result,t.tester,t.notes,t.created_at FROM tests t JOIN gamemodes g ON g.id=t.gamemode_id WHERE t.player_id=? ORDER BY t.id DESC LIMIT 25").all(p.id);
  res.json({username:p.username,discord_id:p.discord_id,ranks,tests});
});
app.post("/api/admin/player",requireAdmin,(req,res)=>{
  const {username,discord_id}=req.body||{};
  if(!username?.trim())return res.status(400).json({error:"Username is required"});
  ensurePlayer(discord_id||("manual-"+Date.now()),username.trim());
  res.json({ok:true});
});
app.post("/api/admin/gamemode",requireAdmin,(req,res)=>{
  const name=String(req.body?.name||"").trim().slice(0,32);
  if(!name)return res.status(400).json({error:"Gamemode name is required"});
  try{db.prepare("INSERT INTO gamemodes(name) VALUES(?)").run(name)}catch{return res.status(409).json({error:"Gamemode already exists"})}
  res.json({ok:true});
});
app.post("/api/admin/rank",requireAdmin,(req,res)=>{
  const {username,discord_id,gamemode,tier}=req.body||{};
  const mode=getMode.get(gamemode||"");
  if(!username||!mode||!TIERS.includes(tier))return res.status(400).json({error:"Enter a player, existing gamemode and valid HT/MT/LT tier (1-6)."});
  const p=ensurePlayer(discord_id||("manual-"+String(username).toLowerCase().replace(/[^a-z0-9]/g,"")),username);
  saveRank.run(p.id,mode.id,tier);
  res.json({ok:true});
});
app.post("/api/admin/test",requireAdmin,(req,res)=>{
  const {username,discord_id,gamemode,result,tester,notes=""}=req.body||{};
  const mode=getMode.get(gamemode||"");
  if(!username||!mode||!result||!tester)return res.status(400).json({error:"Missing test information"});
  const p=ensurePlayer(discord_id||("manual-"+String(username).toLowerCase().replace(/[^a-z0-9]/g,"")),username);
  db.prepare("INSERT INTO tests(player_id,gamemode_id,result,tester,notes) VALUES(?,?,?,?,?)").run(p.id,mode.id,String(result).slice(0,32),String(tester).slice(0,64),String(notes).slice(0,500));
  if(TIERS.includes(result))saveRank.run(p.id,mode.id,result);
  res.json({ok:true});
});

async function startBot(){
  if(!process.env.DISCORD_TOKEN){console.log("DISCORD_TOKEN missing: website-only mode.");return;}
  const client=new Client({intents:[GatewayIntentBits.Guilds]});
  const tierChoices=TIERS.map(t=>({name:t,value:t}));
  const commands=[
    new SlashCommandBuilder().setName("register").setDescription("Register your ion Tier's profile"),
    new SlashCommandBuilder().setName("profile").setDescription("View a player's tier profile").addStringOption(o=>o.setName("player").setDescription("Discord username or ID").setRequired(true)),
    new SlashCommandBuilder().setName("leaderboard").setDescription("View a gamemode leaderboard").addStringOption(o=>o.setName("gamemode").setDescription("Gamemode name").setRequired(true)),
    new SlashCommandBuilder().setName("rank").setDescription("Set a player's tier (Manage Server required)").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addUserOption(o=>o.setName("player").setDescription("Discord player").setRequired(true))
      .addStringOption(o=>o.setName("gamemode").setDescription("Gamemode name").setRequired(true))
      .addStringOption(o=>o.setName("tier").setDescription("Tier").setRequired(true).addChoices(...tierChoices)),
    new SlashCommandBuilder().setName("add-gamemode").setDescription("Add a custom gamemode (Manage Server required)").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addStringOption(o=>o.setName("name").setDescription("Gamemode name").setRequired(true))
  ].map(c=>c.toJSON());
  client.once("ready",async()=>{
    console.log("Discord bot online as "+client.user.tag);
    if(process.env.DISCORD_GUILD_ID){
      const rest=new REST({version:"10"}).setToken(process.env.DISCORD_TOKEN);
      await rest.put(Routes.applicationGuildCommands(client.user.id,process.env.DISCORD_GUILD_ID),{body:commands});
      console.log("Guild slash commands registered.");
    }
  });
  client.on("interactionCreate",async i=>{
    if(!i.isChatInputCommand())return;
    try{
      if(i.commandName==="register"){
        ensurePlayer(i.user.id,i.user.username);
        return i.reply({content:"Your ion Tier's profile is registered.",ephemeral:true});
      }
      if(i.commandName==="profile"){
        const q=i.options.getString("player");
        const p=db.prepare("SELECT * FROM players WHERE username=? COLLATE NOCASE OR discord_id=?").get(q,q);
        if(!p)return i.reply({content:"Player not found. They can use /register first.",ephemeral:true});
        const ranks=db.prepare("SELECT g.name,r.tier FROM ranks r JOIN gamemodes g ON g.id=r.gamemode_id WHERE r.player_id=?").all(p.id);
        const embed=new EmbedBuilder().setTitle(p.username+" — ion Tier's").setColor(0x9cff57)
          .setDescription(ranks.length?ranks.map(x=>"**"+x.name+":** "+x.tier).join("\n"):"No tiers assigned yet.");
        return i.reply({embeds:[embed]});
      }
      if(i.commandName==="leaderboard"){
        const mode=getMode.get(i.options.getString("gamemode"));
        if(!mode)return i.reply({content:"Gamemode not found.",ephemeral:true});
        const order=TIERS.map((t,n)=>"WHEN '"+t+"' THEN "+(n+1)).join(" ");
        const rows=db.prepare("SELECT p.username,r.tier FROM ranks r JOIN players p ON p.id=r.player_id WHERE r.gamemode_id=? ORDER BY CASE r.tier "+order+" ELSE 999 END LIMIT 15").all(mode.id);
        return i.reply({embeds:[new EmbedBuilder().setTitle(mode.name+" leaderboard").setColor(0x9cff57).setDescription(rows.length?rows.map((x,n)=>(n+1)+". **"+x.username+"** — "+x.tier).join("\n"):"No ranked players yet.")]});
      }
      if(i.commandName==="rank"){
        const u=i.options.getUser("player"),mode=getMode.get(i.options.getString("gamemode")),tier=i.options.getString("tier");
        if(!mode)return i.reply({content:"Gamemode not found. Add it with /add-gamemode.",ephemeral:true});
        const p=ensurePlayer(u.id,u.username);saveRank.run(p.id,mode.id,tier);
        return i.reply(u.username+" is now **"+tier+"** in **"+mode.name+"**.");
      }
      if(i.commandName==="add-gamemode"){
        const name=i.options.getString("name").trim().slice(0,32);
        try{db.prepare("INSERT INTO gamemodes(name) VALUES(?)").run(name)}catch{return i.reply({content:"That gamemode already exists.",ephemeral:true})}
        return i.reply("Added gamemode **"+name+"** to ion Tier's.");
      }
    }catch(e){console.error(e);const msg={content:"Command failed. Check the bot logs.",ephemeral:true};if(i.replied||i.deferred)await i.followUp(msg).catch(()=>{});else await i.reply(msg).catch(()=>{});}
  });
  await client.login(process.env.DISCORD_TOKEN);
}
const port=Number(process.env.PORT||3000);
app.listen(port,()=>console.log("ion Tier's website listening on port "+port));
startBot().catch(console.error);
