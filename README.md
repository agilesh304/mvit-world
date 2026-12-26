# MVIT World

Our college campus in 3D, open in a browser tab. Walk in through the gate, meet friends at the canteen, or play 4v4 on the Sports Ground.

**[Play it now](https://mvit-world.pages.dev)**. It works on phones and laptops, with nothing to install.

<a href="https://mvit-world.pages.dev">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/tour-still.webp">
    <img src="docs/images/tour.webp" width="100%" alt="Walking to the college gate, the canteen, a Ground League match, and the campus turning from day to night">
  </picture>
</a>

## What you can do

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/images/league.webp" width="100%" alt="The floodlit Ground League arena with buses, tents and ramps for cover">
      <p><b>Ground League</b><br>Paper flicks and water balloons in 4v4, 2v2 or 1v1. Invite friends with a room code, and bots fill the empty seats.</p>
    </td>
    <td width="33%" valign="top">
      <img src="docs/images/bench.webp" width="100%" alt="A student at the stone bench with three pens on it">
      <p><b>Pen Fight</b><br>Flick the other pen off the bench. Best of three.</p>
    </td>
    <td width="33%" valign="top">
      <img src="docs/images/canteen.webp" width="100%" alt="A student walking past the Small Canteen with a campus dog">
      <p><b>The campus</b><br>Read the MVIT Daily, ride a bicycle, sit with friends, and keep away from PT Sir.</p>
    </td>
  </tr>
</table>

There are also short errands, such as delivering tea before it gets cold, and Last Bench Dodge inside the Main Block. The sky follows the time in India, and the campus changes by itself for Christmas, New Year and Pongal.

**On a laptop:** `W A S D` to walk, `Shift` to run, `Space` to jump, drag to look around, `V` to change the view.<br>
**On a phone:** use the thumb stick.

## How it works

| Part | What it does |
| --- | --- |
| **Campus** | Built in the browser from code and layout data with React Three Fiber, not loaded as one large model |
| **Shared room** | One Cloudflare Durable Object over WebSockets, designed for about 50 players |
| **Backup** | If the room can't be reached, players connect directly to each other through PeerJS |
| **Server** | Cloudflare Pages Functions, with votes in KV and the rest in Supabase |
| **Older devices** | Two quality levels, and a check that fails if a frame needs more than 60 draw calls |

React, TypeScript, Three.js, Tailwind CSS, Cloudflare, Supabase

## Run it

```bash
npm install
npm run dev
```

You can walk the campus and play on your own without any keys. Votes, chat and the shared room need your own Cloudflare and Supabase setup.

```bash
npm run verify   # checks the campus, the rules and the draw calls, without a browser
npm run build
```

| Folder | What's inside |
| --- | --- |
| `src/core/` | The campus, characters, activities and multiplayer |
| `src/seasons/` | Christmas, New Year and Pongal |
| `src/ui/` | Menus, cards and on-screen controls |
| `functions/`, `workers/` | The API and the shared room |
| `supabase/` | Database setup |

## Who made it

Created and led by [Agilesh S](https://agilesh-portfolio.pages.dev), with a small team of fellow students.

A fan-made project by students, for students. It is not an official app of the college.
