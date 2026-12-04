/**
 * @file pdf-headers.tsx
 * @description Renders all 10 distinct resume header layouts (centered classic, editorial kicker,
 * accent left bar, full-bleed solid/tinted banner, split two-column row, boxed Japanese rirekisho grid,
 * terminal prompt, and bold Swiss masthead) with guaranteed `PageMap` header/profile tagging.
 */

import React from 'react';
import { View, Text } from '@formepdf/react';
import type { CvDetail } from '@/contracts/cv.contract';
import type { PdfFontCategory } from './forme-client';
import { pdfFieldKeys, pdfNodeKeys, tagPdfField, tagPdfNode } from './page-map';
import type { PdfPalette } from './pdf-theme';
import type { TemplateStyleSpec } from './template-specs';

export interface BuildResumeHeaderInput {
  cv: CvDetail;
  spec: TemplateStyleSpec;
  palette: PdfPalette;
  contacts: string[];
  baseFs: number;
  fontCategory: PdfFontCategory;
  isSidebar?: boolean;
}

export function buildResumeHeader({
  cv,
  spec,
  palette,
  contacts,
  baseFs,
  fontCategory,
  isSidebar = false,
}: BuildResumeHeaderInput): React.ReactElement {
  const { personalInfo } = cv.content;
  const rawName = personalInfo.fullName || 'YOUR FULL NAME';
  const style = spec.headerStyle;

  const displayName = style === 'editorial-kicker' ? rawName : rawName.toUpperCase();

  const renderContactsBlock = (
    color: string,
    bgColor: string,
    textAlign: 'left' | 'center' | 'right' = 'left',
    fontSize = 8.8
  ) =>
    contacts.length > 0
      ? tagPdfNode(
          pdfNodeKeys.section('profiles'),
          tagPdfField(
            pdfFieldKeys.headerField('contacts'),
            {
              fontCategory,
              fontSizePt: fontSize,
              color,
              bgColor,
              textAlign,
              lineHeight: 1.35,
              editorKind: 'popover',
              popoverKind: 'contacts',
            },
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
        )
      : null;

  if (style === 'solid-band' || style === 'tinted-band') {
    const isSolid = style === 'solid-band';
    const bg =
      palette.headerBg || (isSolid ? palette.hdrRule : palette.accentSoft);
    const ink = palette.headerInk || (isSolid ? '#ffffff' : palette.nameInk);
    const subInk = isSolid ? ink : palette.bodyInk;
    const nameFs = isSidebar ? 15.5 : 19;
    const titleFs = isSidebar ? baseFs - 0.5 : baseFs + 0.5;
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
        {tagPdfField(
          pdfFieldKeys.headerField('fullName'),
          {
            fontCategory,
            fontSizePt: nameFs,
            fontWeight: 'bold',
            color: ink,
            bgColor: bg,
            letterSpacingPt: 0.4,
            uppercase: true,
            editorKind: 'inline',
          },
          <Text
            style={{
              fontSize: nameFs,
              fontWeight: 'bold',
              color: ink,
              letterSpacing: 0.4,
            }}
          >
            {displayName}
          </Text>
        )}
        {personalInfo.title
          ? tagPdfField(
              pdfFieldKeys.headerField('title'),
              {
                fontCategory,
                fontSizePt: titleFs,
                fontWeight: 'bold',
                color: subInk,
                bgColor: bg,
                editorKind: 'inline',
              },
              <Text
                style={{
                  fontSize: titleFs,
                  fontWeight: 'bold',
                  color: subInk,
                  marginTop: 2.5,
                }}
              >
                {personalInfo.title}
              </Text>
            )
          : null}
        {renderContactsBlock(subInk, bg, 'left', isSidebar ? 8 : 8.8)}
      </View>
    );
  }

  if (style === 'boxed-grid') {
    const isBrutalist = spec.id === 'brutalist-mono';
    const nameFs = isBrutalist ? 17 : 18;
    const bg = palette.pageBg;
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
            {tagPdfField(
              pdfFieldKeys.headerField('fullName'),
              {
                fontCategory,
                fontSizePt: nameFs,
                fontWeight: 'bold',
                color: palette.nameInk,
                bgColor: bg,
                letterSpacingPt: 0.4,
                uppercase: true,
                editorKind: 'inline',
              },
              <Text
                style={{
                  fontSize: nameFs,
                  fontWeight: 'bold',
                  color: palette.nameInk,
                  letterSpacing: 0.4,
                }}
              >
                {displayName}
              </Text>
            )}
            {personalInfo.title
              ? tagPdfField(
                  pdfFieldKeys.headerField('title'),
                  {
                    fontCategory,
                    fontSizePt: baseFs,
                    fontWeight: 'bold',
                    color: palette.subInk,
                    bgColor: bg,
                    editorKind: 'inline',
                  },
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
                )
              : null}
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
              tagPdfField(
                pdfFieldKeys.headerField('contacts'),
                {
                  fontCategory,
                  fontSizePt: 8.5,
                  color: palette.bodyInk,
                  bgColor: palette.accentSoft,
                  lineHeight: 1.35,
                  editorKind: 'popover',
                  popoverKind: 'contacts',
                },
                <Text style={{ fontSize: 8.5, color: palette.bodyInk, lineHeight: 1.35 }}>
                  {contacts.join('   |   ')}
                </Text>
              )
            )}
          </View>
        ) : null}
      </View>
    );
  }

  if (style === 'split-row') {
    const bg = palette.pageBg;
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
          {tagPdfField(
            pdfFieldKeys.headerField('fullName'),
            {
              fontCategory,
              fontSizePt: 17.5,
              fontWeight: 'bold',
              color: palette.nameInk,
              bgColor: bg,
              letterSpacingPt: 0.3,
              uppercase: true,
              editorKind: 'inline',
            },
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
          )}
          {personalInfo.title
            ? tagPdfField(
                pdfFieldKeys.headerField('title'),
                {
                  fontCategory,
                  fontSizePt: baseFs,
                  fontWeight: 'bold',
                  color: palette.subInk,
                  bgColor: bg,
                  editorKind: 'inline',
                },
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
              )
            : null}
        </View>
        {contacts.length > 0 ? (
          <View style={{ maxWidth: '46%' }}>
            {renderContactsBlock(palette.contactInk, bg, 'right', 8.3)}
          </View>
        ) : null}
      </View>
    );
  }

  if (style === 'swiss-bold') {
    const bg = palette.pageBg;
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
        {tagPdfField(
          pdfFieldKeys.headerField('fullName'),
          {
            fontCategory,
            fontSizePt: 22.5,
            fontWeight: 'bold',
            color: palette.bodyInk,
            bgColor: bg,
            letterSpacingPt: 0.8,
            uppercase: true,
            editorKind: 'inline',
          },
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
        )}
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
            tagPdfField(
              pdfFieldKeys.headerField('title'),
              {
                fontCategory,
                fontSizePt: baseFs + 0.5,
                fontWeight: 'bold',
                color: palette.hdrRule,
                bgColor: bg,
                editorKind: 'inline',
              },
              <Text style={{ fontSize: baseFs + 0.5, fontWeight: 'bold', color: palette.hdrRule }}>
                {personalInfo.title}
              </Text>
            )
          ) : (
            <View />
          )}
          {contacts.length > 0 ? (
            <View style={{ maxWidth: '58%' }}>
              {renderContactsBlock(palette.contactInk, bg, 'right', 8.5)}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  if (style === 'editorial-kicker') {
    const bg = palette.pageBg;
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
        {personalInfo.title
          ? tagPdfField(
              pdfFieldKeys.headerField('title'),
              {
                fontCategory,
                fontSizePt: 8.5,
                fontWeight: 'bold',
                color: palette.hdrRule,
                bgColor: bg,
                letterSpacingPt: 1.3,
                uppercase: true,
                editorKind: 'inline',
              },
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
            )
          : null}
        {tagPdfField(
          pdfFieldKeys.headerField('fullName'),
          {
            fontCategory,
            fontSizePt: 24,
            fontWeight: 'bold',
            fontStyle: 'italic',
            color: palette.nameInk,
            bgColor: bg,
            editorKind: 'inline',
          },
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
        )}
        {renderContactsBlock(palette.contactInk, bg, 'left', 8.8)}
      </View>
    );
  }

  if (style === 'accent-left-bar') {
    const bg = palette.pageBg;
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
        {tagPdfField(
          pdfFieldKeys.headerField('fullName'),
          {
            fontCategory,
            fontSizePt: 19,
            fontWeight: 'bold',
            color: palette.nameInk,
            bgColor: bg,
            letterSpacingPt: 0.3,
            uppercase: true,
            editorKind: 'inline',
          },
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
        )}
        {personalInfo.title
          ? tagPdfField(
              pdfFieldKeys.headerField('title'),
              {
                fontCategory,
                fontSizePt: baseFs + 0.5,
                fontWeight: 'bold',
                color: palette.hdrRule,
                bgColor: bg,
                editorKind: 'inline',
              },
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
            )
          : null}
        {renderContactsBlock(palette.contactInk, bg, 'left', 8.8)}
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
  const bg =
    isSidebar && palette.sidebarBg ? palette.sidebarBg : palette.pageBg;
  const nameFs = isSidebar ? 15.5 : 19;
  const titleFs = isSidebar ? baseFs - 0.5 : baseFs + 0.5;
  const nameLetterSpacing = spec.id === 'executive-serif' ? 1.2 : 0.3;

  const nameText = tagPdfField(
    pdfFieldKeys.headerField('fullName'),
    {
      fontCategory,
      fontSizePt: nameFs,
      fontWeight: 'bold',
      color: inkName,
      bgColor: bg,
      textAlign: isCentered ? 'center' : 'left',
      letterSpacingPt: nameLetterSpacing,
      uppercase: true,
      editorKind: 'inline',
    },
    <Text
      style={{
        fontSize: nameFs,
        fontWeight: 'bold',
        letterSpacing: nameLetterSpacing,
        color: inkName,
        textAlign: isCentered ? 'center' : 'left',
      }}
    >
      {displayName}
    </Text>
  );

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
      {style === 'terminal' ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          <Text
            style={{
              fontSize: nameFs,
              fontWeight: 'bold',
              letterSpacing: nameLetterSpacing,
              color: inkName,
            }}
          >
            {'> '}
          </Text>
          {nameText}
        </View>
      ) : (
        nameText
      )}

      {personalInfo.title
        ? tagPdfField(
            pdfFieldKeys.headerField('title'),
            {
              fontCategory,
              fontSizePt: titleFs,
              fontWeight: 'bold',
              color: inkTitle,
              bgColor: bg,
              textAlign: isCentered ? 'center' : 'left',
              editorKind: 'inline',
            },
            <Text
              style={{
                fontSize: titleFs,
                fontWeight: 'bold',
                color: inkTitle,
                marginTop: 3,
                textAlign: isCentered ? 'center' : 'left',
              }}
            >
              {personalInfo.title}
            </Text>
          )
        : null}

      {renderContactsBlock(inkContact, bg, isCentered ? 'center' : 'left', isSidebar ? 8.2 : 8.8)}
    </View>
  );
}
