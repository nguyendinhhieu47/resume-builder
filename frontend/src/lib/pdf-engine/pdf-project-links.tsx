/**
 * @file pdf-project-links.tsx
 * @description The addresses of a project: one beside its name when there is room, two on a line of
 * their own under it.
 */

import React from 'react';
import { Text, View } from '@formepdf/react';
import type { ProjectEntry } from '@/contracts/cv.contract';
import { shownAddress, webHref } from '../link-targets';
import { estimatePdfTextWidthPt, lineRoom } from './contact-layout';
import type { PdfFontCategory } from './forme-client';
import { pdfFieldKeys, tagPdfField } from './page-map';
import { breakableText, fitsBeside, linkTo } from './pdf-address';

const DOT = '·';
const DOT_GAP = 5;

export interface ProjectLinksInput {
  project: Pick<ProjectEntry, 'name' | 'url' | 'sourceUrl'>;
  itemId: string;
  nameFs: number;
  fontSize: number;
  ink: string;
  bgColor: string;
  fontCategory: PdfFontCategory;
  /** Room for the text of the entry. */
  widthPt: number;
}

export interface ProjectLinks {
  /** In the row of the name, at its right end. */
  beside: React.ReactElement | null;
  /** On lines of its own below that row. */
  under: React.ReactElement | null;
}

/** Each address is tagged as its field, so a press on it in the preview opens its editor. */
export function projectLinks(input: ProjectLinksInput): ProjectLinks {
  const { project, itemId, nameFs, fontSize, ink, bgColor, fontCategory, widthPt } = input;
  const links = (['url', 'sourceUrl'] as const)
    .map((field) => ({ field, address: shownAddress(project[field]?.trim() ?? ''), href: webHref(project[field]) }))
    .filter(({ address }, index, all) => address && all.findIndex((other) => other.address === address) === index);
  if (links.length === 0) return { beside: null, under: null };

  const style = { fontSize, color: ink };
  const room = lineRoom(widthPt, fontSize, fontCategory);
  const draw = ({ field, address, href }: (typeof links)[number], isWhole: boolean, textAlign: 'left' | 'right' = 'left') =>
    tagPdfField(
      pdfFieldKeys.itemField('projects', itemId, field),
      { fontCategory, fontSizePt: fontSize, color: ink, bgColor, textAlign, editorKind: 'inline' },
      isWhole ? <Text style={style} {...linkTo(href)}>{address}</Text> : breakableText(address, room, style, href)
    );

  const [first, second] = links;
  if (!second) {
    const isBeside = fitsBeside({ name: project.name, nameFs, address: first.address, addressFs: fontSize, fontCategory, widthPt });
    return isBeside ? { beside: draw(first, true, 'right'), under: null } : { beside: null, under: draw(first, false) };
  }

  const widthOf = (text: string) => estimatePdfTextWidthPt(text, fontSize, fontCategory);
  const isOneLine = widthOf(first.address) + widthOf(DOT) + widthOf(second.address) + 2 * DOT_GAP <= widthPt;
  return {
    beside: null,
    under: isOneLine ? (
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: DOT_GAP }}>
        {draw(first, true)}
        <Text style={style}>{DOT}</Text>
        {draw(second, true)}
      </View>
    ) : (
      <View>
        {draw(first, false)}
        {draw(second, false)}
      </View>
    ),
  };
}
