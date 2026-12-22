export function WebsiteLink({ url }: { url?: string }) {
  const href = url?.trim();
  if (!href || !URL.canParse(href) || !/^https?:\/\//i.test(href)) return null;
  return (
    <a className="activity-link website-link" href={href} target="_blank" rel="noreferrer">
      Open website
    </a>
  );
}
