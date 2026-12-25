export const isWebsite = (url?: string): url is string =>
  !!url && URL.canParse(url) && /^https?:\/\//i.test(url);
