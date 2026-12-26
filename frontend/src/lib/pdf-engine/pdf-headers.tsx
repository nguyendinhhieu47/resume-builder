/**
 * @file pdf-headers.tsx
 * @description Renders all 10 distinct resume header layouts (centered classic, editorial kicker,
 * accent left bar, full-bleed solid/tinted banner, split two-column row, boxed Japanese rirekisho grid,
 * terminal prompt, and bold Swiss masthead) with guaranteed `PageMap` header/profile tagging.
 */

import React from 'react';
import { Image, View, Text } from '@formepdf/react';
import type { CvDetail } from '@/contracts/cv.contract';
import type { PdfFontCategory } from './forme-client';
import { shownAddress } from '../link-targets';
import { splitBreakableChunks, type ContactItem } from './contact-items';
import { lineRoom, packContactLines } from './contact-layout';
import { linkTo } from './pdf-address';
import { pdfFieldKeys, pdfNodeKeys, tagPdfField, tagPdfNode } from './page-map';
import type { PdfPalette } from './pdf-theme';
import type { TemplateStyleSpec } from './template-specs';

export interface BuildResumeHeaderInput {
  cv: CvDetail;
  spec: TemplateStyleSpec;
  palette: PdfPalette;
  contacts: ContactItem[];
  baseFs: number;
  fontCategory: PdfFontCategory;
  isSidebar?: boolean;
  /** Where the column cannot widen: a long address breaks after a mark in it, not anywhere. */
  breakLongContacts?: boolean;
  availableWidthPt?: number;
}

function renderAvatar(
  cv: CvDetail,
  borderColor: string,
  size: number
): React.ReactElement | null {
  const avatar = cv.content.personalInfo.avatar;
  if (cv.designConfig?.showAvatar === false || !avatar || !avatar.startsWith('data:image/')) {
    return null;
  }
  const shape = cv.designConfig?.avatarShape || 'circle';
  const radius = shape === 'circle' ? size / 2 : shape === 'rounded' ? 6 : 0;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        borderWidth: 0.75,
        borderColor,
        flexShrink: 0,
      }}
    >
      <Image
        src={avatar}
        width={size}
        height={size}
        alt={cv.content.personalInfo.fullName || 'Avatar'}
      />
    </View>
  );
}

export function buildResumeHeader({
  cv,
  spec,
  palette,
  contacts,
  baseFs,
  fontCategory,
  isSidebar = false,
  breakLongContacts = false,
  availableWidthPt,
}: BuildResumeHeaderInput): React.ReactElement {
  const { personalInfo } = cv.content;
  const rawName = personalInfo.fullName;
  const style = spec.headerStyle;
  const baseAvailableWidthPt = availableWidthPt ?? (isSidebar ? 160 : 495);

  const displayName = style === 'editorial-kicker' ? rawName : rawName.toUpperCase();

  const renderContactsBlock = (
    color: string,
    bgColor: string,
    textAlign: 'left' | 'center' | 'right' = 'left',
    fontSize = 8.8,
    maxWidthPt = baseAvailableWidthPt,
    separator = '  •  ',
    marginTop = 4
  ) => {
    const contactLines = packContactLines(contacts.map(({ value }) => shownAddress(value)), {
      maxWidthPt,
      fontSize,
      fontCategory,
      separator,
    });
    if (contactLines.length === 0) return null;
    // The lines hold the contacts in their order, one text each.
    let shown = 0;
    const linkedLines = contactLines.map((texts) => texts.map((text) => ({ text, link: linkTo(contacts[shown++].href) })));

    return tagPdfNode(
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
        <View style={{ marginTop }}>
          {linkedLines.map((items, idx) => {
            const [first] = items;
            // Only a contact with a line of its own can be too long for it.
            const pieces =
              breakLongContacts && items.length === 1
                ? splitBreakableChunks(first.text, lineRoom(maxWidthPt, fontSize, fontCategory))
                : [first.text];
            const textStyle = { fontSize, color, textAlign, lineHeight: 1.35 };
            if (pieces.length === 1) {
              return (
                <Text key={idx} style={textStyle}>
                  {items.map(({ text, link }, itemIdx) => (
                    <React.Fragment key={itemIdx}>
                      {itemIdx > 0 ? separator : ''}
                      <Text {...link}>{text}</Text>
                    </React.Fragment>
                  ))}
                </Text>
              );
            }
            const justifyContent = textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start';
            return (
              <View key={idx} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent }}>
                {pieces.map((piece, pieceIdx) => (
                  <Text key={pieceIdx} style={textStyle} {...first.link}>
                    {piece}
                  </Text>
                ))}
              </View>
            );
          })}
        </View>
      )
    );
  };

  if (style === 'solid-band' || style === 'tinted-band') {
    const isSolid = style === 'solid-band';
    const bg =
      palette.headerBg || (isSolid ? palette.hdrRule : palette.accentSoft);
    const ink = palette.headerInk || (isSolid ? '#ffffff' : palette.nameInk);
    const subInk = isSolid ? ink : palette.bodyInk;
    const nameFs = isSidebar ? 15.5 : 19;
    const titleFs = isSidebar ? baseFs - 0.5 : baseFs + 0.5;
    const avatarEl = renderAvatar(cv, isSolid ? ink : palette.hdrRule, isSidebar ? 44 : 48);
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          backgroundColor: bg,
          paddingHorizontal: isSidebar ? 10 : 14,
          paddingVertical: isSidebar ? 10 : 12,
          borderRadius: isSidebar ? 4 : 3,
          marginBottom: 9,
          flexDirection: isSidebar ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isSidebar ? 'flex-start' : 'center',
          gap: isSidebar ? 6 : 12,
        }}
      >
        {isSidebar && avatarEl ? avatarEl : null}
        <View style={{ flex: isSidebar ? undefined : 1, width: isSidebar ? '100%' : undefined }}>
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
          {renderContactsBlock(
            subInk,
            bg,
            'left',
            isSidebar ? 8 : 8.8,
            baseAvailableWidthPt - (isSidebar ? 20 : 28) - (!isSidebar && avatarEl ? 60 : 0)
          )}
        </View>
        {!isSidebar && avatarEl ? avatarEl : null}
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
            gap: 12,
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
          {renderAvatar(cv, palette.hdrRule, 46)}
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
            {renderContactsBlock(
              palette.bodyInk,
              palette.accentSoft,
              'left',
              8.5,
              baseAvailableWidthPt - 24,
              '   |   ',
              0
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
          alignItems: 'center',
          gap: 12,
        }}
      >
        {renderAvatar(cv, palette.hdrRule, 44)}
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
            {renderContactsBlock(
              palette.contactInk,
              bg,
              'right',
              8.3,
              baseAvailableWidthPt * 0.46
            )}
          </View>
        ) : null}
      </View>
    );
  }

  if (style === 'swiss-bold') {
    const bg = palette.pageBg;
    const avatarEl = renderAvatar(cv, palette.bodyInk, 48);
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
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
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
          </View>
          {avatarEl}
        </View>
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
                color: palette.accentInk,
                bgColor: bg,
                editorKind: 'inline',
              },
              // Takes what the contacts leave, so that these keep the width their lines are packed for.
              <Text style={{ flex: 1, fontSize: baseFs + 0.5, fontWeight: 'bold', color: palette.accentInk }}>
                {personalInfo.title}
              </Text>
            )
          ) : (
            <View />
          )}
          {contacts.length > 0 ? (
            <View style={{ maxWidth: '58%' }}>
              {renderContactsBlock(
                palette.contactInk,
                bg,
                'right',
                8.5,
                baseAvailableWidthPt * 0.58
              )}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  if (style === 'editorial-kicker') {
    const bg = palette.pageBg;
    const avatarEl = renderAvatar(cv, palette.hdrRule, 50);
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          paddingBottom: 10,
          marginBottom: 9,
          borderBottomWidth: 0.8,
          borderColor: palette.bodyInk,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          {personalInfo.title
            ? tagPdfField(
                pdfFieldKeys.headerField('title'),
                {
                  fontCategory,
                  fontSizePt: 8.5,
                  fontWeight: 'bold',
                  color: palette.accentInk,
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
                    color: palette.accentInk,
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
          {renderContactsBlock(
            palette.contactInk,
            bg,
            'left',
            8.8,
            baseAvailableWidthPt - (avatarEl ? 62 : 0)
          )}
        </View>
        {avatarEl}
      </View>
    );
  }

  if (style === 'accent-left-bar') {
    const bg = palette.pageBg;
    const avatarEl = renderAvatar(cv, palette.hdrRule, 48);
    return tagPdfNode(
      pdfNodeKeys.header(),
      <View
        style={{
          borderLeftWidth: 3.5,
          borderColor: palette.hdrRule,
          paddingLeft: 10,
          paddingVertical: 2,
          marginBottom: 10,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View style={{ flex: 1 }}>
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
                  color: palette.accentInk,
                  bgColor: bg,
                  editorKind: 'inline',
                },
                <Text
                  style={{
                    fontSize: baseFs + 0.5,
                    fontWeight: 'bold',
                    color: palette.accentInk,
                    marginTop: 2.5,
                  }}
                >
                  {personalInfo.title}
                </Text>
              )
            : null}
          {renderContactsBlock(
            palette.contactInk,
            bg,
            'left',
            8.8,
            baseAvailableWidthPt - 14 - (avatarEl ? 60 : 0)
          )}
        </View>
        {avatarEl}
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

  const avatarEl = renderAvatar(
    cv,
    isSidebar && palette.sidebarRule ? palette.sidebarRule : palette.hdrRule,
    isSidebar ? 52 : isCentered ? 52 : 48
  );

  const stackAvatarVertically = isCentered || isSidebar;

  const headerContent = (
    <>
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

      {renderContactsBlock(
        inkContact,
        bg,
        isCentered ? 'center' : 'left',
        isSidebar ? 8.2 : 8.8,
        baseAvailableWidthPt - (!stackAvatarVertically && avatarEl ? 60 : 0)
      )}
    </>
  );

  return tagPdfNode(
    pdfNodeKeys.header(),
    <View
      style={{
        paddingBottom: 9,
        marginBottom: 8,
        borderBottomWidth: spec.id === 'executive-serif' ? 1.8 : 1.2,
        borderColor: isSidebar && palette.sidebarRule ? palette.sidebarRule : palette.hdrRule,
        flexDirection: stackAvatarVertically ? 'column' : 'row',
        justifyContent: stackAvatarVertically ? undefined : 'space-between',
        alignItems: isCentered ? 'center' : stackAvatarVertically ? 'flex-start' : 'center',
        gap: stackAvatarVertically ? 6 : 12,
      }}
    >
      {stackAvatarVertically ? (
        <>
          {avatarEl}
          {headerContent}
        </>
      ) : (
        <>
          <View style={{ flex: 1 }}>{headerContent}</View>
          {avatarEl}
        </>
      )}
    </View>
  );
}
