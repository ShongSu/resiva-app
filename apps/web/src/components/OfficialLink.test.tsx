import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OfficialLink } from './OfficialLink';

/** 官方链接（security-design 6）：只渲染白名单里的 https 地址。 */
describe('OfficialLink', () => {
  it('renders a whitelisted https address with rel and a new window', () => {
    render(
      <OfficialLink
        url="https://www.canada.ca/en/immigration-refugees-citizenship.html"
        label="canada.ca"
        testId="link"
      />,
    );
    const link = screen.getByTestId('link');
    expect(link).toHaveAttribute(
      'href',
      'https://www.canada.ca/en/immigration-refugees-citizenship.html',
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveTextContent('canada.ca');
  });

  it('renders nothing for an address that is not on the whitelist', () => {
    render(<OfficialLink url="https://example.com/page" label="x" testId="link" />);
    expect(screen.queryByTestId('link')).not.toBeInTheDocument();
    render(<OfficialLink url="https://evilcanada.ca/" label="x" testId="link2" />);
    expect(screen.queryByTestId('link2')).not.toBeInTheDocument();
  });

  it('renders nothing for http, a port, or a user name in the address', () => {
    const urls = [
      'http://www.canada.ca/en.html',
      'https://www.canada.ca:8443/en.html',
      'https://user:pass@www.canada.ca/en.html',
    ];
    urls.forEach((url, index) => {
      render(<OfficialLink url={url} label="x" testId={`link-${index}`} />);
      expect(screen.queryByTestId(`link-${index}`), url).not.toBeInTheDocument();
    });
  });

  it('renders nothing when the address is missing', () => {
    render(<OfficialLink url={undefined} label="x" testId="link" />);
    expect(screen.queryByTestId('link')).not.toBeInTheDocument();
  });
});
