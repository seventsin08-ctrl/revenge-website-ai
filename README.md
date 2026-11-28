# X-01

A dark, cinematic 3D announcement site. A bronze bust lit by a glowing halo turns, moves and
re-frames itself as you scroll through seven scenes, one for each line of the message:

1. I did many mistakes
2. Many, in fact. / Not my scars. / Shields & swords.
3. But those mistakes are not my scars — they are the shields and swords that will make me stronger
4. And I will beat you all
5. My ego and obsession on winning will never end
6. 10 / 02 / 2028 with a live countdown
7. I will be back to show you what I have become

Built with [three.js](https://threejs.org) (WebGL, bloom post-processing) and Vite. No framework.

## Run

```bash
npm install
npm run dev      # local dev server
npm run build    # static site in dist/
```

`dist/` is plain static files, so you can host it anywhere: Vercel, Netlify, GitHub Pages or Cloudflare Pages.

## Deploy on Render

Create a **Static Site** with:

- Build Command: `npm ci && npm run build`
- Publish Directory: **`dist`**, not the repository root

`render.yaml` sets this up for you if you deploy with a Render Blueprint.

## Customise

- **Text:** `index.html`, one `<section class="scene">` per scene.
- **Return date / countdown:** `RETURN_DATE` at the top of `src/main.js`.
- **3D choreography:** the `KEYS` array in `src/main.js` holds one keyframe per scene (bust position and rotation, halo position, size, tilt and brightness).
- **Colours and type:** CSS variables at the top of `src/style.css`.

## Credits

The head scan is "Lee Perry-Smith" by Infinite-Realities, licensed CC BY 3.0 and taken from the three.js examples.
