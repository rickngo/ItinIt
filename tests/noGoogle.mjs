const real = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const { hostname } = new URL(input instanceof Request ? input.url : String(input));
  return hostname.endsWith("googleapis.com")
    ? Promise.resolve(new Response("Tests never ask Google.", { status: 503 }))
    : real(input, init);
};
