import { render } from '@testing-library/react';
import React from 'react';

import { CC, CS } from '../runtime';

jest.mock('../runtime/is-server-environment', () => ({
  isServerEnvironment: () => false,
}));

describe('server side hydrate', () => {
  beforeEach(() => {
    jest.spyOn(global.console, 'error');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const flushRuntimeModule = () => {
    jest.resetModules();
    // We need to force this module to re-instantiate because on the client
    // when it does it will move all found SSRd style elements to the head.
    require('../runtime/style-cache');
  };

  const appendHTML = (markup: string) => {
    const elem = document.createElement('div');
    elem.innerHTML = markup;
    document.body.appendChild(elem);
    return elem;
  };

  it('should not log any warnings when hydrating HTML', () => {
    // It's notoriously hard to do both server and client rendering in this test.
    // Instead of doing the server flow we hardcode the result instead.
    const elem = appendHTML(
      `<style data-cmpld="true">.foo{color:blue}</style><div class="foo">hello world</div>`
    );

    const serverNode = elem.querySelector('.foo');
    const ref = React.createRef<HTMLDivElement>();
    flushRuntimeModule();
    render(
      <CC>
        <CS>{['.foo { color: blue; }', '.foo { color: blue; }']}</CS>
        <div ref={ref} className="foo">
          hello world
        </div>
      </CC>,
      { container: elem, hydrate: true }
    );

    // A committed ref on the original node rules out a client-render fallback.
    expect(ref.current).toBe(serverNode);
    expect(console.error).not.toHaveBeenCalled();
  });
});
