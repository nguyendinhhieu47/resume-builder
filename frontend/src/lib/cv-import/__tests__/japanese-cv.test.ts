import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseResumeText } from '../parse-text.ts';

const parse = (body: string) => parseResumeText(`高橋　みお\nmio@example.jp\n\n${body}`, { sourceFormat: 'pdf' });
const jobs = (body: string) =>
  parse(`職務経歴\n${body}`).content.experience.map((job) => [job.position, job.company, job.startDate, job.endDate, job.highlights]);

describe('full-width spaces', () => {
  const A = ['営業部 主任', '株式会社みどり商事', '2019年3月', null, ['新規顧客を40社開拓']];
  const B = ['事務職', '有限会社さくら印刷', '2015年4月', '2019年2月', ['請求書の作成']];

  it('stand between company, position and dates on one line', () => {
    assert.deepEqual(
      jobs('株式会社みどり商事　営業部 主任　2019年3月〜現在\n・新規顧客を40社開拓\n有限会社さくら印刷　事務職　2015年4月〜2019年2月\n・請求書の作成'), [A, B]
    );
    assert.deepEqual(
      jobs('2019年3月〜現在　株式会社みどり商事　営業部 主任\n・新規顧客を40社開拓\n2015年4月〜2019年2月　有限会社さくら印刷　事務職\n・請求書の作成'), [A, B]
    );
    assert.deepEqual(
      jobs('営業部 主任　株式会社みどり商事　2019年3月〜現在\n・新規顧客を40社開拓\n事務職　有限会社さくら印刷　2015年4月〜2019年2月\n・請求書の作成'), [A, B]
    );
  });

  it('inside a name they stay', () => {
    const [[position, company]] = jobs('2019年3月〜現在\n株式会社みどり商事\n営業部　主任\n・新規顧客を40社開拓');
    assert.deepEqual([position, company], ['営業部　主任', '株式会社みどり商事']);
    assert.deepEqual(jobs('株式会社みどり商事　営業部　主任　2019年3月〜現在')[0].slice(0, 2), ['営業部　主任', '株式会社みどり商事']);
    assert.equal(parse('職務経歴\n').content.personalInfo.fullName, '高橋　みお');
  });

  it('a school and its faculty', () => {
    const { education } = parse('学歴\n2011年4月〜2015年3月　東都みなと大学　経済学部').content;
    assert.deepEqual([education[0].institution, education[0].degree], ['東都みなと大学', '経済学部']);
  });
});

describe('rows for coming and leaving with lines between them', () => {
  it('are one job', () => {
    assert.deepEqual(jobs('2018年4月　株式会社あおば商会　入社\n　営業部にて法人営業を担当\n2022年3月　株式会社あおば商会　退社'), [
      ['', '株式会社あおば商会', '2018年4月', '2022年3月', ['営業部にて法人営業を担当']],
    ]);
  });

  it('several jobs, a promotion, a reason and a job that goes on', () => {
    const body = [
      '2012年4月　有限会社さくら印刷　入社', '　印刷機の操作を担当', '2016年10月　主任に昇格', '2018年3月　有限会社さくら印刷　一身上の都合により退社',
      '2018年4月　株式会社あおば商会　入社', '　営業部にて法人営業を担当', '　現在に至る',
    ].join('\n');
    const { content, review } = parse(`職歴\n${body}`);
    assert.deepEqual(content.experience.map((job) => [job.company, job.startDate, job.endDate, job.isCurrentRole]), [
      ['有限会社さくら印刷', '2012年4月', '2018年3月', false], ['株式会社あおば商会', '2018年4月', null, true],
    ]);
    const first = JSON.stringify(content.experience[0].highlights);
    for (const text of ['印刷機の操作を担当', '2016年10月', '主任に昇格', '一身上の都合により']) assert.ok(first.includes(text), text);
    assert.deepEqual(review?.notImported, []);
  });

  it('a row without its other half stays as it is', () => {
    const { experience } = parse('職歴\n2012年4月　有限会社さくら印刷　入社\n2015年4月　株式会社あおば商会　入社\n2018年3月　株式会社あおば商会　退社').content;
    assert.deepEqual(experience.map(({ endDate }) => endDate).at(-1), '2018年3月');
    assert.ok(JSON.stringify(experience).includes('さくら印刷'));
  });
});
