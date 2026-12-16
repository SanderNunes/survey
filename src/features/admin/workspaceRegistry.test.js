import { describe, it, expect } from 'vitest';
import { buildRegistry, resolveRoute, toSearch } from './workspaceRegistry.js';

const on = buildRegistry({ luandaEnabled: true });
const off = buildRegistry({ luandaEnabled: false });
const p = (s) => new URLSearchParams(s);

describe('workspace registry', () => {
  it('only pre-launch when the Luanda flag is off', () => {
    expect(off.map((w) => w.id)).toEqual(['prelaunch']);
    expect(on.map((w) => w.id)).toEqual(['prelaunch', 'luanda']);
  });
});

describe('resolveRoute', () => {
  it('defaults to pre-launch with no params', () => {
    expect(resolveRoute(p(''), on)).toEqual({ ws: 'prelaunch', view: null, replace: false });
  });
  it('direct links to a Luanda view', () => {
    expect(resolveRoute(p('ws=luanda&view=records'), on)).toEqual({ ws: 'luanda', view: 'records', replace: false });
    expect(resolveRoute(p('ws=luanda'), on)).toEqual({ ws: 'luanda', view: 'summary', replace: false });
  });
  it('invalid workspace falls back to pre-launch and rewrites the URL', () => {
    expect(resolveRoute(p('ws=bogus'), on)).toEqual({ ws: 'prelaunch', view: null, replace: true });
  });
  it('invalid view falls back to the default view and rewrites the URL', () => {
    expect(resolveRoute(p('ws=luanda&view=nope'), on)).toEqual({ ws: 'luanda', view: 'summary', replace: true });
  });
  it('a view on a workspace without views is dropped', () => {
    expect(resolveRoute(p('view=records'), on)).toEqual({ ws: 'prelaunch', view: null, replace: true });
  });
  it('disabled flag: ws=luanda resolves to pre-launch', () => {
    expect(resolveRoute(p('ws=luanda&view=records'), off)).toEqual({ ws: 'prelaunch', view: null, replace: true });
  });
  it('ignores any other parameter (filters never live in the URL)', () => {
    const r = resolveRoute(p('ws=luanda&view=records&phone=900000000&q=ana'), on);
    expect(r).toEqual({ ws: 'luanda', view: 'records', replace: false });
    expect(toSearch('luanda', 'records', on)).toBe('?ws=luanda&view=records');
  });
});

describe('toSearch', () => {
  it('keeps the default workspace and default view implicit', () => {
    expect(toSearch('prelaunch', null, on)).toBe('');
    expect(toSearch('luanda', 'summary', on)).toBe('?ws=luanda');
    expect(toSearch('luanda', 'quality', on)).toBe('?ws=luanda&view=quality');
    expect(resolveRoute(p('ws=luanda&view=team'), on).view).toBe('team');
    expect(resolveRoute(p('ws=luanda&view=answers'), on)).toEqual({ ws: 'luanda', view: 'summary', replace: true });
    expect(toSearch('unknown', 'x', on)).toBe('');
  });
});
