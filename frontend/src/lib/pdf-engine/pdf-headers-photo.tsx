/**
 * Header layouts of the photo templates (`photo-*` header styles).
 *
 * Each style fills up to three slots: `top` (full width above the columns), `sidebar` (top of
 * the side column) and `main` (top of the main column). A slot it does not use returns null.
 * Name, title and contacts carry the same PageMap keys as the classic headers so tap-to-edit
 * works the same way.
 */

import React from 'react';
import { Image, Svg, Text, View } from '@formepdf/react';
import type { CvDetail } from '@/contracts/cv.contract';
import type { ContactItem } from './contact-items';
import type { PdfFontCategory } from './forme-client';
import { pdfFieldKeys, pdfNodeKeys, tagPdfField, tagPdfNode } from './page-map';
import { buildPhotoContactBlock, type PhotoContactLayout } from './pdf-contact-rows';
import type { PdfPalette } from './pdf-theme';
import { readableInk } from './template-colors';
import { mixHex, type TemplateStyleSpec } from './template-specs';
import { resolveAvatarShape } from './photo-layout';
import { diagonalHeaderHeight, readableTracking, resolvePhotoInks, splitNameForTwoWeights } from './photo-shapes';

export type PhotoHeaderPart = 'top' | 'sidebar' | 'main';

/** Distance from the slot's content box to the page edges it may paint up to. */
export interface PhotoBleed {
  top: number;
  left: number;
  right: number;
}

export interface BuildPhotoHeaderInput {
  cv: CvDetail;
  spec: TemplateStyleSpec;
  palette: PdfPalette;
  contactItems: ContactItem[];
  baseFs: number;
  fontCategory: PdfFontCategory;
  part: PhotoHeaderPart;
  availableWidthPt: number;
  bleed: PhotoBleed;
}

function photoAvatar(
  cv: CvDetail,
  spec: TemplateStyleSpec,
  size: number,
  ring?: { color: string; width: number }
): React.ReactElement | null {
  const avatar = cv.content.personalInfo.avatar;
  if (cv.designConfig?.showAvatar === false || !avatar || !avatar.startsWith('data:image/')) return null;
  const shape = resolveAvatarShape(spec, cv.designConfig);
  const radius = shape === 'circle' ? size / 2 : shape === 'rounded' ? Math.round(size * 0.12) : 0;
  const ringWidth = ring?.width ?? 0;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        borderWidth: ringWidth,
        borderColor: ring?.color ?? 'transparent',
        flexShrink: 0,
      }}
    >
      <Image src={avatar} width={size - ringWidth * 2} height={size - ringWidth * 2} alt={cv.content.personalInfo.fullName || 'Avatar'} />
    </View>
  );
}

interface TextOpts {
  fs: number;
  color: string;
  bg: string;
  fontCategory: PdfFontCategory;
  align?: 'left' | 'center';
  uppercase?: boolean;
  letterSpacing?: number;
  bold?: boolean;
  marginTop?: number;
}

function nameEl(cv: CvDetail, o: TextOpts): React.ReactElement {
  const raw = cv.content.personalInfo.fullName || 'YOUR FULL NAME';
  return tagPdfField(
    pdfFieldKeys.headerField('fullName'),
    {
      fontCategory: o.fontCategory,
      fontSizePt: o.fs,
      fontWeight: 'bold',
      color: o.color,
      bgColor: o.bg,
      textAlign: o.align ?? 'left',
      letterSpacingPt: readableTracking(o.fs, o.letterSpacing ?? 0.3),
      uppercase: o.uppercase ?? false,
      editorKind: 'inline',
    },
    <Text
      style={{
        fontSize: o.fs,
        fontWeight: 'bold',
        color: o.color,
        letterSpacing: readableTracking(o.fs, o.letterSpacing ?? 0.3),
        textAlign: o.align ?? 'left',
        lineHeight: 1.15,
      }}
    >
      {o.uppercase ? raw.toUpperCase() : raw}
    </Text>
  );
}

function twoWeightNameEl(cv: CvDetail, o: TextOpts & { lightColor: string }): React.ReactElement {
  const { light, bold } = splitNameForTwoWeights(cv.content.personalInfo.fullName || 'YOUR FULL NAME');
  return tagPdfField(
    pdfFieldKeys.headerField('fullName'),
    {
      fontCategory: o.fontCategory,
      fontSizePt: o.fs,
      fontWeight: 'bold',
      color: o.color,
      bgColor: o.bg,
      textAlign: 'left',
      letterSpacingPt: 0.3,
      uppercase: false,
      editorKind: 'inline',
    },
    <Text style={{ fontSize: o.fs, color: o.color, letterSpacing: 0.3, lineHeight: 1.15 }}>
      {light ? <Text style={{ color: o.lightColor }}>{`${light} `}</Text> : null}
      <Text style={{ fontWeight: 'bold' }}>{bold}</Text>
    </Text>
  );
}

function titleEl(cv: CvDetail, o: TextOpts): React.ReactElement | null {
  const title = cv.content.personalInfo.title;
  if (!title) return null;
  return tagPdfField(
    pdfFieldKeys.headerField('title'),
    {
      fontCategory: o.fontCategory,
      fontSizePt: o.fs,
      fontWeight: o.bold ? 'bold' : 'normal',
      color: o.color,
      bgColor: o.bg,
      textAlign: o.align ?? 'left',
      letterSpacingPt: readableTracking(o.fs, o.letterSpacing ?? 0),
      uppercase: o.uppercase ?? false,
      editorKind: 'inline',
    },
    <Text
      style={{
        fontSize: o.fs,
        fontWeight: o.bold ? 'bold' : 'normal',
        color: o.color,
        letterSpacing: readableTracking(o.fs, o.letterSpacing ?? 0),
        textAlign: o.align ?? 'left',
        marginTop: o.marginTop ?? 3,
      }}
    >
      {o.uppercase ? title.toUpperCase() : title}
    </Text>
  );
}

function sidebarColors(palette: PdfPalette) {
  const bg = palette.sidebarBg || palette.pageBg;
  return {
    bg,
    ink: palette.sidebarInk || palette.bodyInk,
    accentInk: palette.sidebarSubInk || palette.hdrRule,
  };
}

function contactLayout(spec: TemplateStyleSpec, fallback: PhotoContactLayout): PhotoContactLayout {
  const s = spec.contactStyle;
  return s === 'icon-rows' || s === 'labelled' || s === 'icon-inline' ? s : fallback;
}

function header(el: React.ReactElement): React.ReactElement {
  return tagPdfNode(pdfNodeKeys.header(), el);
}

function sidebarHeader(input: BuildPhotoHeaderInput, withToneBlock: boolean): React.ReactElement {
  const { cv, spec, palette, contactItems, baseFs, fontCategory, bleed } = input;
  const side = sidebarColors(palette);
  const blockBg = withToneBlock ? mixHex(side.bg, '#ffffff', 0.84) : side.bg;
  const blockInks = withToneBlock ? resolvePhotoInks(blockBg) : { ink: side.ink, subInk: side.accentInk };
  const size = spec.avatarSizePt ?? 80;
  const ringColor = withToneBlock ? mixHex(blockBg, '#ffffff', 0.4) : '#ffffff';
  const top = (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: withToneBlock ? blockBg : undefined,
        marginTop: withToneBlock ? -bleed.top : 0,
        marginLeft: withToneBlock ? -bleed.left : 0,
        marginRight: withToneBlock ? -bleed.right : 0,
        paddingTop: withToneBlock ? Math.max(18, bleed.top * 0.6) : 4,
        paddingBottom: withToneBlock ? 14 : 4,
        paddingLeft: withToneBlock ? bleed.left : 0,
        paddingRight: withToneBlock ? bleed.right : 0,
      }}
    >
      {photoAvatar(cv, spec, size, { color: ringColor, width: 2.5 })}
      <View style={{ marginTop: 9, width: '100%' }}>
        {nameEl(cv, { fs: 15.5, color: blockInks.ink, bg: blockBg, fontCategory, align: 'center', uppercase: true, letterSpacing: 0.8 })}
        {titleEl(cv, { fs: baseFs - 0.5, color: blockInks.subInk, bg: blockBg, fontCategory, align: 'center', letterSpacing: 0.6, marginTop: 4 })}
      </View>
    </View>
  );
  return header(
    <View style={{ marginBottom: 12 }}>
      {top}
      {buildPhotoContactBlock({
        items: contactItems,
        layout: contactLayout(spec, 'icon-rows'),
        fontCategory,
        fontSize: baseFs - 1.2,
        ink: side.ink,
        iconColor: side.accentInk,
        labelInk: side.accentInk,
        bgColor: side.bg,
        marginTop: 13,
      })}
    </View>
  );
}

function splitSidebar(input: BuildPhotoHeaderInput): React.ReactElement {
  const { cv, spec, palette, contactItems, baseFs, fontCategory, availableWidthPt } = input;
  const side = sidebarColors(palette);
  const size = Math.min(spec.avatarSizePt ?? 80, availableWidthPt);
  const avatar = photoAvatar(cv, spec, size, { color: palette.sidebarRule || palette.hdrRule, width: spec.sidebarBleed ? 0 : 1 });
  return header(
    <View style={{ marginBottom: 12 }}>
      {avatar ? <View style={{ alignItems: 'center', marginBottom: 12 }}>{avatar}</View> : null}
      {buildPhotoContactBlock({
        items: contactItems,
        layout: contactLayout(spec, 'icon-rows'),
        fontCategory,
        fontSize: baseFs - 1.2,
        ink: side.ink,
        iconColor: spec.sidebarBleed ? side.accentInk : palette.hdrRule,
        labelInk: side.accentInk,
        bgColor: side.bg,
      })}
    </View>
  );
}

function splitMain(input: BuildPhotoHeaderInput): React.ReactElement {
  const { cv, spec, palette, baseFs, fontCategory } = input;
  const upper = Boolean(spec.nameUppercase);
  const rule =
    spec.headingStyle === 'double-underline' ? (
      <View style={{ marginTop: 8 }}>
        <View style={{ height: 1.6, backgroundColor: palette.hdrRule }} />
        <View style={{ height: 0.6, backgroundColor: palette.hdrRule, marginTop: 1.6 }} />
      </View>
    ) : spec.headingStyle === 'solid-bar' ? null : (
      <View style={{ height: 0.8, backgroundColor: palette.secRule, marginTop: 8 }} />
    );
  return header(
    <View style={{ marginBottom: 14 }}>
      {nameEl(cv, {
        fs: upper ? 25 : 22,
        color: upper ? palette.bodyInk : palette.nameInk,
        bg: palette.pageBg,
        fontCategory,
        uppercase: upper,
        letterSpacing: upper ? 1.2 : 0.3,
      })}
      {titleEl(cv, {
        fs: baseFs + (upper ? 0 : 0.5),
        color: upper ? palette.accentInk : palette.subInk,
        bg: palette.pageBg,
        fontCategory,
        uppercase: upper,
        letterSpacing: upper ? 2.2 : 0.2,
        bold: upper,
        marginTop: 4,
      })}
      {rule}
    </View>
  );
}

function bandOverlap(input: BuildPhotoHeaderInput): React.ReactElement {
  const { cv, spec, palette, baseFs, fontCategory, bleed } = input;
  const bandBg = palette.hdrRule;
  const inks = resolvePhotoInks(bandBg, palette.headerInk);
  const size = spec.avatarSizePt ?? 72;
  const avatar = photoAvatar(cv, spec, size, { color: '#ffffff', width: 3 });
  const overlap = avatar ? Math.round(size * 0.4) : 0;
  return header(
    <View style={{ marginBottom: overlap + 12 }}>
      <View
        style={{
          backgroundColor: bandBg,
          marginTop: -bleed.top,
          marginLeft: -bleed.left,
          marginRight: -bleed.right,
          paddingTop: Math.max(22, bleed.top * 0.75),
          paddingBottom: 18,
          paddingLeft: bleed.left,
          paddingRight: bleed.right + (avatar ? size + 14 : 0),
          minHeight: avatar ? Math.max(22, bleed.top * 0.75) + size * 0.6 + 18 : undefined,
          position: 'relative',
        }}
      >
        {nameEl(cv, { fs: 23, color: inks.ink, bg: bandBg, fontCategory, uppercase: true, letterSpacing: 1.2 })}
        {titleEl(cv, { fs: baseFs + 0.5, color: inks.subInk, bg: bandBg, fontCategory, letterSpacing: 1.6, uppercase: true, marginTop: 5 })}
        {avatar ? (
          // Absolute offsets are measured from the band's content box (inside its padding).
          <View style={{ position: 'absolute', right: -(size + 14), bottom: -(overlap + 18) }}>{avatar}</View>
        ) : null}
      </View>
    </View>
  );
}

function bandPhotoLeft(input: BuildPhotoHeaderInput): React.ReactElement {
  const { cv, spec, palette, contactItems, baseFs, fontCategory, bleed } = input;
  const bandBg = palette.hdrRule;
  const inks = resolvePhotoInks(bandBg, palette.headerInk);
  const avatar = photoAvatar(cv, spec, spec.avatarSizePt ?? 66, { color: '#ffffff', width: 2.5 });
  return header(
    <View
      style={{
        backgroundColor: bandBg,
        marginTop: -bleed.top,
        marginLeft: -bleed.left,
        marginRight: -bleed.right,
        marginBottom: 16,
        paddingTop: Math.max(20, bleed.top * 0.7),
        paddingBottom: 18,
        paddingLeft: bleed.left,
        paddingRight: bleed.right,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      }}
    >
      {avatar}
      <View style={{ flex: 1 }}>
        {nameEl(cv, { fs: 22, color: inks.ink, bg: bandBg, fontCategory, uppercase: true, letterSpacing: 1 })}
        {titleEl(cv, { fs: baseFs + 0.5, color: inks.subInk, bg: bandBg, fontCategory, marginTop: 4 })}
        {buildPhotoContactBlock({
          items: contactItems,
          layout: 'icon-inline',
          fontCategory,
          fontSize: baseFs - 1.5,
          ink: inks.ink,
          iconColor: inks.ink,
          bgColor: bandBg,
          marginTop: 8,
        })}
      </View>
    </View>
  );
}

function photoRow(input: BuildPhotoHeaderInput, centered: boolean): React.ReactElement {
  const { cv, spec, palette, contactItems, baseFs, fontCategory } = input;
  const avatar = photoAvatar(cv, spec, spec.avatarSizePt ?? 60, { color: palette.hdrRule, width: centered ? 0 : 1.2 });
  const text = (
    <View style={{ flex: centered ? undefined : 1, width: centered ? '100%' : undefined }}>
      {nameEl(cv, {
        fs: centered ? 21 : 22,
        color: centered ? palette.bodyInk : palette.nameInk,
        bg: palette.pageBg,
        fontCategory,
        align: centered ? 'center' : 'left',
        uppercase: centered,
        letterSpacing: centered ? 3 : 0.3,
      })}
      {titleEl(cv, {
        fs: baseFs + (centered ? -0.5 : 0.5),
        color: palette.subInk,
        bg: palette.pageBg,
        fontCategory,
        align: centered ? 'center' : 'left',
        uppercase: centered,
        letterSpacing: centered ? 2.2 : 0.2,
        marginTop: centered ? 5 : 3,
      })}
      {buildPhotoContactBlock({
        items: contactItems,
        layout: 'icon-inline',
        fontCategory,
        fontSize: baseFs - 1.3,
        ink: palette.contactInk,
        iconColor: palette.hdrRule,
        bgColor: palette.pageBg,
        align: centered ? 'center' : 'left',
        marginTop: 7,
      })}
    </View>
  );
  return header(
    <View
      style={{
        flexDirection: centered ? 'column' : 'row',
        alignItems: 'center',
        gap: centered ? 8 : 16,
        paddingBottom: 11,
        marginBottom: 13,
        borderBottomWidth: centered ? 0.6 : 1.5,
        borderColor: centered ? palette.chromeRule : palette.hdrRule,
      }}
    >
      {avatar}
      {text}
    </View>
  );
}

function twoWeightTop(input: BuildPhotoHeaderInput): React.ReactElement {
  const { cv, spec, palette, baseFs, fontCategory, bleed } = input;
  const avatar = photoAvatar(cv, spec, spec.avatarSizePt ?? 62, { color: palette.hdrRule, width: 1.5 });
  return header(
    <View
      style={{
        backgroundColor: palette.pageBg,
        marginTop: -bleed.top,
        marginLeft: -bleed.left,
        marginRight: -bleed.right,
        marginBottom: 14,
        paddingTop: bleed.top,
        paddingBottom: 14,
        paddingLeft: bleed.left,
        paddingRight: bleed.right,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        borderBottomWidth: 0.6,
        borderColor: palette.secRule,
      }}
    >
      <View style={{ flex: 1 }}>
        {twoWeightNameEl(cv, { fs: 25, color: palette.nameInk, lightColor: palette.subInk, bg: palette.pageBg, fontCategory })}
        {titleEl(cv, { fs: baseFs - 0.5, color: palette.subInk, bg: palette.pageBg, fontCategory, uppercase: true, letterSpacing: 2.6, marginTop: 6 })}
      </View>
      {avatar}
    </View>
  );
}

function diagonalTop(input: BuildPhotoHeaderInput): React.ReactElement {
  const { cv, spec, palette, contactItems, baseFs, fontCategory, bleed, availableWidthPt } = input;
  const bg = palette.hdrRule;
  const second = spec.secondAccent || mixHex(bg, '#ffffff', 0.5);
  const inks = resolvePhotoInks(bg, palette.headerInk);
  // The second accent belongs to the template; next to an own accent it can be too pale to read.
  const secondInk = readableInk(bg, second, inks.ink);
  const width = availableWidthPt + bleed.left + bleed.right;
  const size = spec.avatarSizePt ?? 70;
  const avatar = photoAvatar(cv, spec, size, { color: '#ffffff', width: 3 });
  const x1 = width * 0.7;
  const x2 = width * 0.6;
  const textWidth = x2 - bleed.left - 12;
  const height = diagonalHeaderHeight({
    name: cv.content.personalInfo.fullName || 'YOUR FULL NAME',
    title: cv.content.personalInfo.title || '',
    contacts: contactItems.map((item) => item.value),
    textWidthPt: textWidth,
    nameFs: 20,
    baseFs,
    fontCategory,
    avatarPt: avatar ? size : 0,
    bleedTop: bleed.top,
  });
  const photoWidth = availableWidthPt - textWidth;
  return header(
    <View
      style={{
        position: 'relative',
        height,
        marginTop: -bleed.top,
        marginLeft: -bleed.left,
        marginRight: -bleed.right,
        marginBottom: 16,
        backgroundColor: bg,
      }}
    >
      {/* The engine paints absolutely positioned boxes last, so the shape stays in normal
          flow and the text + photo layer is the absolute one on top of it. */}
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <path d={`M ${x1} 0 L ${width} 0 L ${width} ${height} L ${x2} ${height} Z`} fill={second} />
      </Svg>
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width,
          flexDirection: 'row',
          alignItems: 'center',
          height,
          paddingTop: Math.round(bleed.top * 0.5),
          paddingLeft: bleed.left,
          paddingRight: bleed.right,
        }}
      >
        <View style={{ width: textWidth }}>
          {nameEl(cv, { fs: 20, color: inks.ink, bg, fontCategory, uppercase: true, letterSpacing: 1 })}
          {titleEl(cv, { fs: baseFs, color: secondInk, bg, fontCategory, letterSpacing: 1.4, uppercase: true, bold: true, marginTop: 4 })}
          {buildPhotoContactBlock({
            items: contactItems,
            layout: 'icon-inline',
            fontCategory,
            fontSize: baseFs - 1.8,
            ink: inks.ink,
            iconColor: secondInk,
            bgColor: bg,
            marginTop: 7,
          })}
        </View>
        <View style={{ width: photoWidth, alignItems: 'center' }}>{avatar}</View>
      </View>
    </View>
  );
}

function sidebarContactsOnly(input: BuildPhotoHeaderInput): React.ReactElement | null {
  const { spec, palette, contactItems, baseFs, fontCategory } = input;
  const side = sidebarColors(palette);
  const block = buildPhotoContactBlock({
    items: contactItems,
    layout: contactLayout(spec, 'icon-rows'),
    fontCategory,
    fontSize: baseFs - 1.2,
    ink: side.ink,
    iconColor: side.accentInk,
    labelInk: side.accentInk,
    bgColor: side.bg,
  });
  return block ? <View style={{ marginBottom: 12 }}>{block}</View> : null;
}

/** Returns the slot's header content for a `photo-*` header style, or null when it has none. */
export function buildPhotoResumeHeader(input: BuildPhotoHeaderInput): React.ReactElement | null {
  const { part } = input;
  switch (input.spec.headerStyle) {
    case 'photo-sidebar-block':
      return part === 'sidebar' ? sidebarHeader(input, true) : null;
    case 'photo-sidebar-stack':
      return part === 'sidebar' ? sidebarHeader(input, false) : null;
    case 'photo-split':
      return part === 'sidebar' ? splitSidebar(input) : part === 'main' ? splitMain(input) : null;
    case 'photo-band-overlap':
      return part === 'top' ? bandOverlap(input) : part === 'sidebar' ? sidebarContactsOnly(input) : null;
    case 'photo-band-photo-left':
      return part === 'top' ? bandPhotoLeft(input) : null;
    case 'photo-row':
      return part === 'top' ? photoRow(input, false) : null;
    case 'photo-centered':
      return part === 'top' ? photoRow(input, true) : null;
    case 'photo-two-weight':
      return part === 'top' ? twoWeightTop(input) : part === 'sidebar' ? sidebarContactsOnly(input) : null;
    case 'photo-diagonal':
      return part === 'top' ? diagonalTop(input) : null;
    default:
      return null;
  }
}
