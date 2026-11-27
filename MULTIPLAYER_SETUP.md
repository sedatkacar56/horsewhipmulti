# Multiplayer setup

The root page is the phone-friendly multiplayer game. The original single-device game is preserved at `/classic.html`.

## Run locally

Install Node.js 20 or later, then run:

```sh
npm install
npm start
```

Open `http://localhost:10000` in a browser. For phone play on the same Wi-Fi, open the computer's local network IP with port `10000`.

## Deploy on Render

This version needs a **Web Service** because rooms and live races use WebSockets. The current Static Site service cannot host the multiplayer server.

1. Push these project files to the GitHub repository.
2. In Render, create a **New Web Service** and connect that repository, or create a Blueprint from the included `render.yaml`.
3. Use the repository root as the Root Directory. The service uses `npm install` to build and `npm start` to launch.
4. Open the new service's `onrender.com` URL and share it with players. One person creates a room and shares the invite link or room code.

Rooms are kept in memory while the server is running. If Render restarts the service, active rooms end and players create a new room.

## Game rules in this version

- Rooms support 2–8 players, with one unique horse per player.
- The room creator is the host and starts the race once at least two players have joined.
- Whip: 10 uses; spur: 3 uses; block: 3 uses and slows a horse close ahead for a short time.
- Players can use the large touch buttons on phones or W, Q, and E on a keyboard.
