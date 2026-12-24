import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';

import {
  companyInitial,
  companyShape,
  filterApplications,
  firstStageWithItems,
  groupByStage,
  neighbourId,
  safeJobUrl,
  withLocalChanges,
} from '../board.ts';

const application = (id: string, status: JobStatus = 'saved', extra: Partial<JobApplication> = {}): JobApplication => ({
  id,
  company: `Company ${id}`,
  position: 'Dev',
  status,
  contacts: [],
  createdAt: '',
  updatedAt: '',
  ...extra,
});

describe('groupByStage', () => {
  it('has every stage in board order and keeps the order of the list', () => {
    const groups = groupByStage([application('1', 'offer'), application('2'), application('3', 'offer')]);
    assert.deepEqual(
      groups.map((group) => [group.stage, group.items.map((item) => item.id)]),
      [['saved', ['2']], ['applied', []], ['interviewing', []], ['offer', ['1', '3']], ['rejected', []]],
    );
  });
});

describe('filterApplications', () => {
  const items = [
    application('1', 'saved', { company: 'Điện Máy Xanh' }),
    application('2', 'saved', { position: 'Data Analyst' }),
    application('3', 'saved', { notes: 'Gặp chị Hoa' }),
  ];
  const ids = (query: string) => filterApplications(items, query).map((item) => item.id);

  it('looks in company, position and notes, whatever the case', () => {
    assert.deepEqual(ids('điện máy'), ['1']);
    assert.deepEqual(ids(' DATA '), ['2']);
    assert.deepEqual(ids('hoa'), ['3']);
    assert.deepEqual(ids('nope'), []);
  });

  it('matches text typed in another Unicode form', () => {
    assert.deepEqual(ids('Điện Máy'.normalize('NFD')), ['1']);
  });

  it('gives everything for a blank query', () => {
    assert.equal(ids('  ').length, 3);
  });
});

describe('firstStageWithItems', () => {
  it('is the first stage that has an application, or the first stage of all', () => {
    assert.equal(firstStageWithItems([application('1', 'offer'), application('2', 'applied')]), 'applied');
    assert.equal(firstStageWithItems([]), 'saved');
  });
});

describe('neighbourId', () => {
  const items = [application('1'), application('2', 'offer'), application('3'), application('4')];

  it('is the next application of the same stage, else the one before', () => {
    assert.equal(neighbourId(items, '1'), '3');
    assert.equal(neighbourId(items, '4'), '3');
  });

  it('is null for the last one of a stage and for an unknown id', () => {
    assert.equal(neighbourId(items, '2'), null);
    assert.equal(neighbourId(items, 'x'), null);
  });
});

describe('safeJobUrl', () => {
  it('lets only http and https through', () => {
    assert.equal(safeJobUrl('https://a.vn/x?y=1'), 'https://a.vn/x?y=1');
    assert.equal(safeJobUrl('  http://a.vn '), 'http://a.vn/');
    for (const url of ['javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///c:/x', 'a.vn/x', '//a.vn', '', null, undefined]) {
      assert.equal(safeJobUrl(url), null, String(url));
    }
  });
});

describe('companyShape and companyInitial', () => {
  it('give one application the same shape every time', () => {
    assert.equal(companyShape('abc'), companyShape('abc'));
    const shapes = new Set(Array.from({ length: 40 }, (_, i) => companyShape(`id-${i}`)));
    assert.ok(shapes.size > 1);
  });

  it('give one letter, without breaking characters, and nothing when there is no letter', () => {
    assert.equal(companyInitial('shopee vn'), 'S');
    assert.equal(companyInitial('  đất việt'), 'Đ');
    assert.equal(companyInitial('字节跳动'), '字');
    assert.equal(companyInitial('🚀'), '');
  });
});

describe('withLocalChanges', () => {
  const item = (id: string) => ({ id }) as JobApplication;

  it('keeps on top what was added while the list was loading', () => {
    const ids = withLocalChanges([item('a'), item('b')], [item('new')], new Set()).map(({ id }) => id);
    assert.deepEqual(ids, ['new', 'a', 'b']);
  });

  it('shows it once when the list has it already', () => {
    const ids = withLocalChanges([item('new'), item('a')], [item('new')], new Set()).map(({ id }) => id);
    assert.deepEqual(ids, ['new', 'a']);
  });

  it('leaves out what was deleted while the list was loading', () => {
    const ids = withLocalChanges([item('a'), item('b')], [item('new')], new Set(['a', 'new'])).map(({ id }) => id);
    assert.deepEqual(ids, ['b']);
  });
});
