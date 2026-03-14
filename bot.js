const { Client, GatewayIntentBits } = require("discord.js");
const axios = require("axios");

// -------------------
// CONFIGURATION
// -------------------
require('dotenv').config();

const TOKEN = process.env.DISCORD_TOKEN;
const ROBLOSECURITY = process.env.ROBLOSECURITY;

const CHECK_INTERVAL = 30000; // 30 seconds

// -------------------
// CLIENT SETUP
// -------------------
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// -------------------
// TRACKING VARIABLES
// -------------------
let trackedUserId = null;
let channelId = null;
let lastStatus = null;
let lastUniverseId = null;
let lastGameId = null;

// -------------------
// READY EVENT
// -------------------
client.once("ready", () => {
    console.log(`Logged in as ${client.user.tag}`);
});

// -------------------
// MESSAGE COMMAND HANDLER
// -------------------
client.on("messageCreate", async (message) => {
    if (message.author.bot) return;

    const content = message.content.trim();
    if (content.startsWith("!track")) {
        const args = content.split(" ");
        if (!args[1]) {
            message.reply(" Please provide a Roblox user ID. Example: `!track 74381318`");
            return;
        }

        const userId = parseInt(args[1]);
        if (isNaN(userId)) {
            message.reply(" Roblox user ID must be a number.");
            return;
        }

        trackedUserId = userId;
        channelId = message.channel.id;
        lastStatus = null;
        lastUniverseId = null;
        lastGameId = null;

        message.reply(` Now tracking Roblox user **${trackedUserId}**`);
    }
});

// -------------------
// CHECK ROBLOX PRESENCE
// -------------------
async function checkPresence() {
    if (!trackedUserId || !channelId) return;

    try {
        // 1️⃣ Get presence
        const res = await axios.post(
            "https://presence.roblox.com/v1/presence/users",
            { userIds: [trackedUserId] },
            {
                headers: {
                    "Content-Type": "application/json",
                    "Cookie": `.ROBLOSECURITY=${ROBLOSECURITY}`
                }
            }
        );

        const presence = res.data.userPresences[0];
        const status = presence.userPresenceType; // 0=offline,1=online,2=in-game,3=studio
        const universeId = presence.universeId || null;
        const gameId = presence.gameId || null;

        let channel = await client.channels.fetch(channelId);

        // -------------------
        // STATUS CHANGE: OFFLINE → ONLINE
        // -------------------
        if (status !== lastStatus) {
            if (status === 1) {
                // User went online
                channel.send(`@everyone Roblox user **${trackedUserId}** is now online!\nProfile: https://www.roblox.com/users/${trackedUserId}/profile`);
            }
            lastStatus = status;
        }

        // -------------------
        // IN-GAME NOTIFICATIONS
        // -------------------
        if (status === 2) {

            // Fetch game name
            let gameName = "Unknown Game";
            if (universeId) {
                try {
                    const gameRes = await axios.get(`https://games.roblox.com/v1/games?universeIds=${universeId}`);
                    const gameData = gameRes.data.data[0];
                    if (gameData && gameData.name) {
                        gameName = gameData.name;
                    }
                } catch (err) {
                    console.error("Error fetching game info:", err.message);
                }
            }

            // Determine message type
            if (lastUniverseId !== universeId) {
                // User joined a new game
                channel.send(`@everyone Roblox user **${trackedUserId}** just joined **${gameName}**!\nProfile: https://www.roblox.com/users/${trackedUserId}/profile`);
            } else if (lastGameId !== gameId) {
                // User switched servers in the same game
                channel.send(`@everyone Roblox user **${trackedUserId}** switched servers in **${gameName}**!\nProfile: https://www.roblox.com/users/${trackedUserId}/profile`);
            }

            // Update last values
            lastUniverseId = universeId;
            lastGameId = gameId;
        }

    } catch (err) {
        console.error("Error checking presence:", err.message);
    }
}

// -------------------
// START LOOP
// -------------------
setInterval(checkPresence, CHECK_INTERVAL);

// -------------------
// LOGIN
// -------------------
client.login(TOKEN);
