<script>
  import '#lib/components/sport-colors.css';
</script>

<svelte:head>
  <title>Huddl</title>
  <meta name="description" content="Find people to play with." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
  <link href="https://fonts.googleapis.com/css2?family=Nunito:wght@600;700;800;900&family=Quicksand:wght@600;700&display=swap" rel="stylesheet" />
</svelte:head>

<slot />

<style>
  :global(*),
  :global(*::before),
  :global(*::after) {
    box-sizing: border-box;
  }
  :global(input),
  :global(textarea),
  :global(select) {
    font-size: 16px !important;
    line-height: 1.2;
    -webkit-text-size-adjust: 100%;
  }

</style>
