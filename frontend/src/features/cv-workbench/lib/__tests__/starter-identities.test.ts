import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CvContent, IndustryPresetId } from '../../../../contracts/cv.contract.ts';
import { SAMPLE_CV_DATA } from '../sample-data.ts';
import { INDUSTRY_PRESET_IDS } from '../../../../lib/resume-presets.ts';
import { createStarterCvForIndustry } from '../../../../lib/starter-cv.ts';

const EN: Record<IndustryPresetId, string> = {
  tech: 'Ada Lovelace',
  business: 'Cleopatra',
  creative: 'Leonardo da Vinci',
  academic: 'Dr. Hippocrates, MD, MSc',
  general: 'Gustave Eiffel',
};
const NAMES = {
  en: (industry: IndustryPresetId) => EN[industry],
  vi: (industry: IndustryPresetId) => (industry === 'tech' ? 'Thạch Sanh' : 'Mai An Tiêm'),
  ja: () => 'エイダ・ラブレス',
  ko: () => '에이다 러브레이스',
  'zh-CN': () => '阿达·洛芙莱斯',
  'zh-TW': () => '愛達·勒芙蕾絲',
};

/** The people the samples had before; no handle or link of theirs may stay behind. */
const OLD =
  /mercer|minh ?-?quan|minh ?anh|minhanh|elena\.?(design|tran)|elenatran|hoang ?nam|jordan ?-?\.?taylor|thu ?ha|minjun|mingjun|quan\.nguyen/i;

function checkIdentity(content: CvContent, name: string): void {
  const { fullName, email, website } = content.personalInfo;
  assert.equal(fullName, name);
  assert.doesNotMatch(JSON.stringify(content), OLD);
  assert.match(email ?? '', /@example\.(com|org|jp|kr)$/);
  assert.ok(!website || /^https:\/\/[a-z-]+\.example\.com$/.test(website), `website ${website}`);
}

for (const [language, nameOf] of Object.entries(NAMES)) {
  for (const industry of INDUSTRY_PRESET_IDS) {
    test(`the ${language} starter CV for "${industry}" is one well-known figure throughout`, () => {
      const cv = createStarterCvForIndustry(industry, language as keyof typeof NAMES);
      checkIdentity(cv.content, nameOf(industry));
    });
  }
}

test('the sample CV of the builder is Ada Lovelace throughout', () => {
  checkIdentity(SAMPLE_CV_DATA.content, 'Ada Lovelace');
});
