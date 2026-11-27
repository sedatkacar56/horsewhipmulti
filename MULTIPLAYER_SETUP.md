# Multiplayer setup

The home page keeps the original horse race game, including its horse roster, sprites, race track, AI runners, race rules, and results. The room panel lets up to three people each select one distinct horse. The server host simulates the original race and sends the shared horse positions to the other players.

## Deploy on Render

This version needs a **Web Service** because rooms and race updates use WebSockets. The existing Static Site service cannot run the multiplayer server.

1. Push the project files to the GitHub repository.
2. In Render, create a **New Web Service** and connect that repository. You can also create a Blueprint from the included `render.yaml`.
3. Use the repository root as the Root Directory. Set the build command to `npm install` and the start command to `npm start`.
4. Open the new service's `.onrender.com` URL. One person creates a room and shares its invite link or code.

The original single-device game page is also available at `/classic.html`.

## Playing

- The first person to create a room is host. Two or three players can join; each chooses a different horse from the game's original roster.
- The host starts the race. The existing race roster and AI runners stay in the race.
- Each player uses the original game's whip, spur, and pressure/block powers on their selected horse. The multiplayer buttons work on phones; the original keyboard controls also work.
- Rooms live in server memory. If Render restarts the Web Service, players create a new room.
