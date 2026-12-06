<main class="legal">
  <header><a class="brand" href="/about">HUDDL</a><a href="/login">Sign in</a></header>
  <article><slot /></article>
  <footer><a href="/about">About Huddl</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a></footer>
</main>
<style>
  .legal{max-width:780px;margin:auto;padding:24px 18px 48px;color:#171717;font:600 16px/1.65 Nunito,Arial,sans-serif;overflow-wrap:anywhere}
  header,footer{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
  header{margin-bottom:24px}footer{margin-top:28px;font-size:14px;justify-content:flex-start}
  a{color:#403477;text-underline-offset:3px}.brand{font-size:22px;font-weight:900;letter-spacing:.08em}
  article{border:2px solid #171717;border-radius:24px;padding:clamp(18px,5vw,36px);box-shadow:-4px 5px 0 #d9d4e8;background:#fff}
  article :global(h1){font-size:clamp(28px,6vw,40px);line-height:1.15;margin:0 0 16px}
  article :global(h2){font-size:20px;line-height:1.3;margin:26px 0 8px}
  article :global(p),article :global(ul){margin:0 0 12px}
  article :global(a){color:#403477;text-underline-offset:3px}
</style>
