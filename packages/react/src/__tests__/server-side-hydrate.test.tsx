import { render } from '@testing-library/react';
import React from 'react';

import { CC, CS } from '../runtime';

jest.mock('../runtime/is-server-environment', () => ({
  isServerEnvironment: () => false,
}));

describe('server side hydrate', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    document.head.querySelectorAll('style[data-cmpld]').forEach((style) => style.remove());
  });

  const hydrate = (markup: string) => {
    const elem = document.createElement('div');
    elem.innerHTML = markup;
    document.body.appendChild(elem);
    const serverNode = elem.querySelector('.foo');
    expect(serverNode).not.toBeNull();

    // Client initialization moves marked SSR styles to the head before React hydrates.
    jest.resetModules();
    require('../runtime/style-cache');

    const ref = React.createRef<HTMLDivElement>();
    const onRecoverableError = jest.fn();
    render(
      <CC>
        <CS>{['.foo { color: blue; }', '.foo { color: blue; }']}</CS>
        <div ref={ref} className="foo">
          hello world
        </div>
      </CC>,
      { container: elem, hydrate: true, onRecoverableError }
    );

    return { serverNode, clientNode: ref.current, onRecoverableError };
  };

  it('reuses the server node without warnings when the Compiled style is moved', () => {
    const errorSpy = jest.spyOn(console, 'error');
    const { serverNode, clientNode, onRecoverableError } = hydrate(
      '<style data-cmpld="true">.foo{color:blue}</style><div class="foo">hello world</div>'
    );

    expect(clientNode).toBe(serverNode);
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('falls back to client rendering when an unmarked style blocks hydration', () => {
    // Without data-cmpld, React finds a style where it expects the div.
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { serverNode, clientNode, onRecoverableError } = hydrate(
      '<style>.foo{color:blue}</style><div class="foo">hello world</div>'
    );

    expect(onRecoverableError).toHaveBeenCalled();
    expect(clientNode).not.toBe(serverNode);
    expect(clientNode?.textContent).toBe('hello world');
  });
});
