import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useApp } from '@/store/app';

const nav: { pathname: string; query: Record<string, any> } = {
  pathname: '/websites/1',
  query: {},
};

let shareValue: any = null;
let board: { board: { type: string }; editing: boolean } | null = null;

vi.mock('./context/useBoard', () => ({
  useBoard: () => board,
}));

vi.mock('./useNavigation', () => ({
  useNavigation: () => nav,
}));

vi.mock('./context/useShare', () => ({
  useShare: () => shareValue,
}));

import { useFilterParameters } from './useFilterParameters';

function setup(props?: Parameters<typeof useFilterParameters>[0]) {
  return renderHook(() => useFilterParameters(props)).result.current;
}

describe('useFilterParameters', () => {
  beforeEach(() => {
    nav.pathname = '/websites/1';
    nav.query = {};
    shareValue = null;
    board = null;
  });

  test('includes filter-column params and session property filters', () => {
    nav.query = { path: 'x', spf1: 'y', notAField: 'z' };
    const params = setup();

    expect(params.path).toBe('x');
    expect(params.spf1).toBe('y');
    expect(params).not.toHaveProperty('notAField');
  });

  test('includes event property filters on the events path', () => {
    nav.pathname = '/websites/1/events';
    nav.query = { epf1: 'e' };
    const params = setup();

    expect(params.epf1).toBe('e');
  });

  test('excludes event property filters on the website overview', () => {
    nav.pathname = '/websites/1';
    nav.query = { epf1: 'e' };
    const params = setup();

    expect(params).not.toHaveProperty('epf1');
  });

  test('dashboard date conditions use the report timezone and only stats opt into comparison', () => {
    nav.pathname = '/websites/1/app-reports/dashboards';
    nav.query = { epf1: '4.af.renewedAt.2026-10-01', compare: 'yoy' };
    const timezone = useApp.getState().timezone;
    try {
      useApp.setState({ timezone: 'Pacific/Honolulu' });
      expect(setup({ includeComparison: true })).toMatchObject({
        ...nav.query,
        timezone: 'Pacific/Honolulu',
      });
      expect(setup()).not.toHaveProperty('compare');
      expect(setup({ excludeEventProperty: 'renewedAt' })).not.toHaveProperty('timezone');
    } finally {
      useApp.setState({ timezone });
    }
  });

  test('platform suggestions omit only that property while dashboard queries keep all filters', () => {
    nav.pathname = '/teams/abc/websites/1/app-reports/dashboards/';
    nav.query = {
      epf0: '1.eq.platform.iOS',
      epf2: '2.gt.cart%2Esize.4',
      epf3: '1.neq.platform.web',
      spf0: '1.eq.platform.other',
      country: 'US',
      testMode: 'true',
    };
    expect(setup()).toMatchObject({
      epf0: nav.query.epf0,
      epf2: nav.query.epf2,
      epf3: nav.query.epf3,
    });
    const suggestions = setup({ excludeEventProperty: 'platform' });
    expect(suggestions).toMatchObject({
      epf0: nav.query.epf2,
      spf0: nav.query.spf0,
      country: 'US',
      tag: 'test',
    });
    nav.query = { ...nav.query, epf0: nav.query.epf2, epf1: '1.eq.platform.web' };
    delete nav.query.epf2;
    delete nav.query.epf3;
    expect(setup({ excludeEventProperty: 'platform' })).toEqual(suggestions);
  });

  test('only website board viewers can forward event filters, subject to share permissions', () => {
    nav.pathname = '/boards/1';
    nav.query = { epf0: '1.eq.platform.iOS' };
    board = { board: { type: 'link' }, editing: false };
    expect(setup()).not.toHaveProperty('epf0');
    board.board.type = 'website';
    expect(setup()).toMatchObject(nav.query);
    board.editing = true;
    expect(setup()).not.toHaveProperty('epf0');
    board.editing = false;
    nav.pathname = '/share/example';
    shareValue = { parameters: { allowFilter: true } };
    expect(setup()).toMatchObject(nav.query);
    shareValue.parameters.allowFilter = false;
    expect(setup()).not.toHaveProperty('epf0');
  });

  test('strips trailing index when matching filter columns', () => {
    nav.query = { path12: 'x' };
    const params = setup();

    expect(params.path12).toBe('x');
  });

  test('passes through search, segment, cohort, excludeBounce and match when allowed', () => {
    nav.query = {
      search: 's',
      segment: 'seg',
      cohort: 'co',
      excludeBounce: '1',
      match: 'all',
    };
    const params = setup();

    expect(params).toMatchObject({
      search: 's',
      segment: 'seg',
      cohort: 'co',
      excludeBounce: '1',
      match: 'all',
    });
  });

  test('includes pagination by default', () => {
    nav.query = { page: '2', pageSize: '25' };
    const params = setup();

    expect(params.page).toBe('2');
    expect(params.pageSize).toBe('25');
  });

  test('omits pagination when includePagination is false', () => {
    nav.query = { page: '2', pageSize: '25' };
    const params = setup({ includePagination: false });

    expect(params).not.toHaveProperty('page');
    expect(params).not.toHaveProperty('pageSize');
  });

  test('maps testMode=true to tag=test when no explicit tag filter is set', () => {
    nav.query = { testMode: 'true' };
    const params = setup();

    expect(params.tag).toBe('test');
  });

  test('drops filter params and share-gated params when filtering is disallowed', () => {
    shareValue = { parameters: { allowFilter: false } };
    nav.query = {
      path: 'x',
      spf1: 'y',
      search: 's',
      segment: 'seg',
      cohort: 'co',
      excludeBounce: '1',
      match: 'all',
    };
    const params = setup();

    // filter columns and property filters are excluded entirely
    expect(params).not.toHaveProperty('path');
    expect(params).not.toHaveProperty('spf1');
    // share-gated params become undefined
    expect(params.segment).toBeUndefined();
    expect(params.cohort).toBeUndefined();
    expect(params.excludeBounce).toBeUndefined();
    expect(params.match).toBeUndefined();
    // search is always passed through
    expect(params.search).toBe('s');
  });
});
