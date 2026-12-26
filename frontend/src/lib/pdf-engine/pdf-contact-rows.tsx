/**
 * Contact blocks with icons for the photo-template headers: one item per row, labelled
 * blocks ("Điện thoại" / value), or a single wrapping line of icon + value pairs.
 */

import React from 'react';
import { Svg, Text, View } from '@formepdf/react';
import { shownAddress } from '../link-targets';
import { CONTACT_ICON_PATHS } from './contact-icons';
import { splitBreakableChunks, type ContactItem, type ContactKind } from './contact-items';
import type { PdfFontCategory } from './forme-client';
import { linkTo } from './pdf-address';
import { pdfFieldKeys, pdfNodeKeys, tagPdfField, tagPdfNode } from './page-map';

export type PhotoContactLayout = 'icon-rows' | 'labelled' | 'icon-inline';

export interface PhotoContactBlockInput {
  items: ContactItem[];
  layout: PhotoContactLayout;
  fontCategory: PdfFontCategory;
  fontSize: number;
  ink: string;
  iconColor: string;
  labelInk?: string;
  bgColor: string;
  align?: 'left' | 'center';
  marginTop?: number;
}

export function ContactIcon({ kind, size, color }: { kind: ContactKind; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {CONTACT_ICON_PATHS[kind].map((d, idx) => (
        <path
          key={idx}
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}

/** A contact value; long URLs become a wrapping row of pieces (see splitBreakableChunks). */
function ContactValue({ item, fontSize, color, flex }: { item: ContactItem; fontSize: number; color: string; flex?: number }) {
  const value = shownAddress(item.value);
  const link = linkTo(item.href);
  const chunks = splitBreakableChunks(value);
  const style = { fontSize, color, lineHeight: 1.3 };
  if (chunks.length === 1) return <Text style={flex ? { flex, ...style } : style} {...link}>{value}</Text>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', ...(flex ? { flex } : {}) }}>
      {chunks.map((chunk, i) => (
        <Text key={i} style={style} {...link}>
          {chunk}
        </Text>
      ))}
    </View>
  );
}

function renderRows(input: PhotoContactBlockInput): React.ReactElement {
  const { items, fontSize, ink, iconColor } = input;
  const iconSize = fontSize + 0.6;
  return (
    <View>
      {items.map((item, idx) => (
        <View
          key={`${item.kind}-${idx}`}
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 3.5 }}
        >
          <View style={{ paddingTop: 1 }}>
            <ContactIcon kind={item.kind} size={iconSize} color={iconColor} />
          </View>
          <ContactValue item={item} fontSize={fontSize} color={ink} flex={1} />
        </View>
      ))}
    </View>
  );
}

function renderLabelled(input: PhotoContactBlockInput): React.ReactElement {
  const { items, fontSize, ink, labelInk } = input;
  return (
    <View>
      {items.map((item, idx) => (
        <View key={`${item.kind}-${idx}`} style={{ marginBottom: 5 }}>
          <Text
            style={{
              fontSize: fontSize - 0.6,
              fontWeight: 'bold',
              color: labelInk ?? ink,
              letterSpacing: 0.4,
            }}
          >
            {item.label.toUpperCase()}
          </Text>
          <ContactValue item={item} fontSize={fontSize} color={ink} />
        </View>
      ))}
    </View>
  );
}

function renderInline(input: PhotoContactBlockInput): React.ReactElement {
  const { items, fontSize, ink, iconColor, align = 'left' } = input;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: align === 'center' ? 'center' : 'flex-start',
        columnGap: 11,
        rowGap: 2,
      }}
    >
      {items.map((item, idx) => (
        <View key={`${item.kind}-${idx}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 3.5 }}>
          <ContactIcon kind={item.kind} size={fontSize} color={iconColor} />
          <Text style={{ fontSize, color: ink }} {...linkTo(item.href)}>{shownAddress(item.value)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Tagged like the classic header contacts so a tap opens the contacts editor. */
export function buildPhotoContactBlock(input: PhotoContactBlockInput): React.ReactElement | null {
  if (input.items.length === 0) return null;
  const body =
    input.layout === 'labelled'
      ? renderLabelled(input)
      : input.layout === 'icon-inline'
        ? renderInline(input)
        : renderRows(input);
  return tagPdfNode(
    pdfNodeKeys.section('profiles'),
    tagPdfField(
      pdfFieldKeys.headerField('contacts'),
      {
        fontCategory: input.fontCategory,
        fontSizePt: input.fontSize,
        color: input.ink,
        bgColor: input.bgColor,
        textAlign: input.align ?? 'left',
        lineHeight: 1.3,
        editorKind: 'popover',
        popoverKind: 'contacts',
      },
      <View style={{ marginTop: input.marginTop ?? 0 }}>{body}</View>
    )
  );
}
