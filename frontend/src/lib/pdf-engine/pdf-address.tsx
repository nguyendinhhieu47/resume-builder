/**
 * @file pdf-address.tsx
 * @description The row with the title of an entry, and addresses that can be pressed.
 */

import React from 'react';
import { Text, View } from '@formepdf/react';
import { splitDetailLines } from './contact-items';
import { estimatePdfTextWidthPt, type LineRoom } from './contact-layout';
import type { PdfFontCategory } from './forme-client';
import type { TemplateStyleSpec } from './template-specs';

/** A title and what stands beside it are not of one size: their baselines meet, not their tops. */
export const TITLE_ROW = {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: 8,
} as const;

/** The `href` of a text, or nothing: the engine takes no empty one. */
export const linkTo = (href: string | undefined): { href?: string } => (href ? { href } : {});

export interface AddressTextStyle {
  fontSize: number;
  color: string;
  fontStyle?: 'normal' | 'italic';
}

/**
 * A text in a column it may be too long for. The engine widens a column to its longest word, which
 * would push the next column off the paper: such a word is drawn in pieces that can wrap.
 */
export function breakableText(value: string, room: LineRoom, style: AddressTextStyle, href?: string): React.ReactElement {
  const lines = splitDetailLines(value, room);
  if (lines.length === 1 && lines[0].length === 1) return <Text style={style} {...linkTo(href)}>{value}</Text>;
  return (
    <View>
      {lines.map((pieces, lineIndex) => (
        <View key={lineIndex} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {pieces.map((piece, index) => (
            <Text key={index} style={style} {...linkTo(href)}>
              {piece}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Room for the text of an entry: the column without what the template draws around it. */
export function entryWidthPt({ spec, columnWidthPt }: { spec: TemplateStyleSpec; columnWidthPt: number }): number {
  if (spec.layoutMode === 'labeled-rows') return (columnWidthPt - 12) * 0.75;
  if (spec.layoutMode === 'ruled-grid') return columnWidthPt - 14;
  if (spec.sectionDecoration === 'card') return columnWidthPt - 19;
  return spec.sectionDecoration === 'timeline' ? columnWidthPt - 11 : columnWidthPt;
}

/** Whether an address has room beside the name of its project, both on one line. */
export function fitsBeside(input: {
  name: string;
  nameFs: number;
  address: string;
  addressFs: number;
  fontCategory: PdfFontCategory;
  widthPt: number;
}): boolean {
  // Bold letters are wider than the estimate.
  const name = estimatePdfTextWidthPt(input.name, input.nameFs, input.fontCategory) * 1.06;
  const address = estimatePdfTextWidthPt(input.address, input.addressFs, input.fontCategory);
  return name + TITLE_ROW.gap + address <= input.widthPt;
}
