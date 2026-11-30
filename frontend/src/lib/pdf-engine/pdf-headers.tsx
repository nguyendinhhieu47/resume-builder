/**
 * @file pdf-headers.tsx
 * @description Renders all 10 distinct resume header layouts (centered classic, editorial kicker,
 * accent left bar, full-bleed solid/tinted banner, split two-column row, boxed Japanese rirekisho grid,
 * terminal prompt, and bold Swiss masthead) with guaranteed `PageMap` header/profile tagging.
 */

import React from 'react';
import { View, Text } from '@formepdf/react';
import type { CvDetail } from '@/contracts/cv.contract';
import { pdfNodeKeys, tagPdfNode } from './page-map';
import type { PdfPalette } from './pdf-theme';
import type { TemplateStyleSpec } from './template-specs';

export interface BuildResumeHeaderInput {
  cv: CvDetail;
  spec: TemplateStyleSpec;
  palette: PdfPalette;
  contacts: string[];
  baseFs: number;
  isSidebar?: boolean;
}

export function buildResumeHeader({
  cv,
  spec,
  palette,
  contacts,
  baseFs,
  isSidebar = false,
}: BuildResumeHeaderInput): React.ReactElement {
  const { personalInfo } = cv.content;
  const rawName = personalInfo.fullName || 'YOUR FULL NAME';
  const style = spec.headerStyle;

  const displayName =
    style === 'editorial-kicker'
      ? rawName
      : style === 'terminal'
        ? `> ${rawName.toUpperCase()}`
        : rawName.toUpperCase();

  const renderContactsBlock = (
    color: string,
    textAlign: 'left' | 'center' | 'right' = 'left',
    fontSize = 8.8
  ) =>
    contacts.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('profiles'),
          <Text
            style={{
              fontSize,
              color,
              marginTop: 4,
              textAlign,
              lineHeight: 1.35,
            }}
          >
            {contacts.join('  •  ')}
          </Text>
        )
      : null;

  if (style === 'solid-band' || style === 'tinted-band') {
    const isSolid = style === 'solid-band';
    const bg =
      palette.headerBg || (isSolid ? palette.hdrRule : palette.accentSoft);
    const ink = palette.headerInk || (isSolid ? '#ffffff' : palette.nameInk);
    const subInk = isSolid ? ink : palette.bodyInk;
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          backgroundColor: bg,
          paddingHorizontal: isSidebar ? 10 : 14,
          paddingVertical: isSidebar ? 10 : 12,
          borderRadius: isSidebar ? 4 : 3,
          marginBottom: 9,
          alignItems: 'flex-start',
        }}
      >
        <Text
          style={{
            fontSize: isSidebar ? 15.5 : 19,
            fontWeight: 'bold',
            color: ink,
            letterSpacing: 0.4,
          }}
        >
          {displayName}
        </Text>
        {personalInfo.title ? (
          <Text
            style={{
              fontSize: isSidebar ? baseFs - 0.5 : baseFs + 0.5,
              fontWeight: 'bold',
              color: subInk,
              marginTop: 2.5,
            }}
          >
            {personalInfo.title}
          </Text>
        ) : null}
        {renderContactsBlock(subInk, 'left', isSidebar ? 8 : 8.8)}
      </View>
    );
  }

  if (style === 'boxed-grid') {
    const isBrutalist = spec.id === 'brutalist-mono';
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          borderWidth: isBrutalist ? 1.8 : 1.1,
          borderColor: palette.hdrRule,
          marginBottom: 9,
        }}
      >
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 8,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: isBrutalist ? 17 : 18,
                fontWeight: 'bold',
                color: palette.nameInk,
                letterSpacing: 0.4,
              }}
            >
              {displayName}
            </Text>
            {personalInfo.title ? (
              <Text
                style={{
                  fontSize: baseFs,
                  fontWeight: 'bold',
                  color: palette.subInk,
                  marginTop: 2,
                }}
              >
                {personalInfo.title}
              </Text>
            ) : null}
          </View>
        </View>
        {contacts.length > 0 ? (
          <View
            style={{
              borderTopWidth: isBrutalist ? 1.2 : 0.75,
              borderColor: palette.secRule,
              backgroundColor: palette.accentSoft,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
          >
            {tagPdfNode(
              pdfNodeKeys.section('profiles'),
              <Text style={{ fontSize: 8.5, color: palette.bodyInk, lineHeight: 1.35 }}>
                {contacts.join('   |   ')}
              </Text>
            )}
          </View>
        ) : null}
      </View>
    );
  }

  if (style === 'split-row') {
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          paddingBottom: 7,
          marginBottom: 7,
          borderBottomWidth: 1.3,
          borderColor: palette.hdrRule,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 12,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: 17.5,
              fontWeight: 'bold',
              color: palette.nameInk,
              letterSpacing: 0.3,
            }}
          >
            {displayName}
          </Text>
          {personalInfo.title ? (
            <Text
              style={{
                fontSize: baseFs,
                fontWeight: 'bold',
                color: palette.subInk,
                marginTop: 2,
              }}
            >
              {personalInfo.title}
            </Text>
          ) : null}
        </View>
        {contacts.length > 0 ? (
          <View style={{ maxWidth: '46%' }}>
            {renderContactsBlock(palette.contactInk, 'right', 8.3)}
          </View>
        ) : null}
      </View>
    );
  }

  if (style === 'swiss-bold') {
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          paddingBottom: 9,
          marginBottom: 10,
          borderBottomWidth: 2.2,
          borderColor: palette.bodyInk,
        }}
      >
        <Text
          style={{
            fontSize: 22.5,
            fontWeight: 'bold',
            color: palette.bodyInk,
            letterSpacing: 0.8,
          }}
        >
          {displayName}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            marginTop: 4,
            gap: 12,
          }}
        >
          {personalInfo.title ? (
            <Text style={{ fontSize: baseFs + 0.5, fontWeight: 'bold', color: palette.hdrRule }}>
              {personalInfo.title}
            </Text>
          ) : (
            <View />
          )}
          {contacts.length > 0 ? (
            <View style={{ maxWidth: '58%' }}>
              {renderContactsBlock(palette.contactInk, 'right', 8.5)}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  if (style === 'editorial-kicker') {
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          paddingBottom: 10,
          marginBottom: 9,
          borderBottomWidth: 0.8,
          borderColor: palette.bodyInk,
          alignItems: 'flex-start',
        }}
      >
        {personalInfo.title ? (
          <Text
            style={{
              fontSize: 8.5,
              fontWeight: 'bold',
              letterSpacing: 1.3,
              color: palette.hdrRule,
              marginBottom: 3,
            }}
          >
            {personalInfo.title.toUpperCase()}
          </Text>
        ) : null}
        <Text
          style={{
            fontSize: 24,
            fontWeight: 'bold',
            fontStyle: 'italic',
            color: palette.nameInk,
          }}
        >
          {displayName}
        </Text>
        {renderContactsBlock(palette.contactInk, 'left', 8.8)}
      </View>
    );
  }

  if (style === 'accent-left-bar') {
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          borderLeftWidth: 3.5,
          borderColor: palette.hdrRule,
          paddingLeft: 10,
          paddingVertical: 2,
          marginBottom: 10,
        }}
      >
        <Text
          style={{
            fontSize: 19,
            fontWeight: 'bold',
            color: palette.nameInk,
            letterSpacing: 0.3,
          }}
        >
          {displayName}
        </Text>
        {personalInfo.title ? (
          <Text
            style={{
              fontSize: baseFs + 0.5,
              fontWeight: 'bold',
              color: palette.hdrRule,
              marginTop: 2.5,
            }}
          >
            {personalInfo.title}
          </Text>
        ) : null}
        {renderContactsBlock(palette.contactInk, 'left', 8.8)}
      </View>
    );
  }

  const isCentered = style === 'classic-centered';
  const inkName =
    isSidebar && palette.sidebarInk ? palette.sidebarInk : palette.nameInk;
  const inkTitle =
    isSidebar && palette.sidebarSubInk ? palette.sidebarSubInk : palette.bodyInk;
  const inkContact =
    isSidebar && palette.sidebarInk ? palette.sidebarInk : palette.contactInk;

  return tagPdfNode(
    pdfNodeKeys.header(),
    <View
      style={{
        paddingBottom: 9,
        marginBottom: 8,
        borderBottomWidth: spec.id === 'executive-serif' ? 1.8 : 1.2,
        borderColor: isSidebar && palette.sidebarSubInk ? palette.sidebarSubInk : palette.hdrRule,
        alignItems: isCentered ? 'center' : 'flex-start',
      }}
    >
      <Text
        style={{
          fontSize: isSidebar ? 15.5 : 19,
          fontWeight: 'bold',
          letterSpacing: spec.id === 'executive-serif' ? 1.2 : 0.3,
          color: inkName,
          textAlign: isCentered ? 'center' : 'left',
        }}
      >
        {displayName}
      </Text>

      {personalInfo.title ? (
        <Text
          style={{
            fontSize: isSidebar ? baseFs - 0.5 : baseFs + 0.5,
            fontWeight: 'bold',
            color: inkTitle,
            marginTop: 3,
            textAlign: isCentered ? 'center' : 'left',
          }}
        >
          {personalInfo.title}
        </Text>
      ) : null}

      {renderContactsBlock(inkContact, isCentered ? 'center' : 'left', isSidebar ? 8.2 : 8.8)}
    </View>
  );
}
