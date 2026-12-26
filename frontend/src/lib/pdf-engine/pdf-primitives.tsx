/**
 * @file pdf-primitives.tsx
 * @description Pure builder functions returning concrete Forme `<View>` / `<Text>` primitives
 * for all 11 section heading styles, bullet lists, skill pill badges, and timeline rails.
 * Invoked as plain functions (not JSX wrappers) so `collectFormeSourceMap` tags every node.
 */

import React from 'react';
import { Svg, View, Text } from '@formepdf/react';
import type { PdfFontCategory } from './forme-client';
import { hasWideText } from './contact-layout';
import { pdfFieldKeys, tagPdfField, type PdfFieldStyleMeta } from './page-map';
import { isPhotoHeadingStyle, renderPhotoHeading } from './pdf-headings-photo';
import { isLightHex, type TemplateHeadingStyle } from './template-specs';
import { starPolygonPoints } from './photo-shapes';
import type { PageSpacing } from './spacing';
import { headingInkOn, readableShade } from './template-colors';

export interface SectionHeadingProps {
  title: string;
  tpl: string;
  isTwoCol: boolean;
  secFs: number;
  secRule: string;
  secTitleInk: string;
  headingStyle?: TemplateHeadingStyle;
  sectionIndex?: number;
  accentSoft?: string;
  pillBg?: string;
  pillInk?: string;
  spacing: Pick<PageSpacing, 'section' | 'heading'>;
  insideCard?: boolean;
  /** A ruled frame follows, which touches a solid bar. */
  insideGrid?: boolean;
  fieldKey?: string;
  fontCategory?: PdfFontCategory;
  bgColor?: string;
  /** Fixed second colour (two-tone templates), used by `underline-short`. */
  secondAccent?: string;
  /** Colour of bands, bars and dots; the ink of the title when left out. */
  headingFill?: string;
}

export function SectionHeading({
  title,
  tpl,
  isTwoCol,
  secFs,
  secRule,
  secTitleInk,
  headingStyle = 'underline',
  sectionIndex = 1,
  pillBg = '#f4f4f5',
  pillInk = '#111827',
  spacing,
  insideCard = false,
  insideGrid = false,
  fieldKey,
  fontCategory = 'sans',
  bgColor = '#ffffff',
  secondAccent,
  headingFill = secTitleInk,
}: SectionHeadingProps): React.ReactElement {
  const topMargin = insideCard ? 0 : spacing.section;
  const bottomMargin = spacing.heading;
  const isTerminal = headingStyle === 'terminal' || tpl === 'terminal-noir';
  const formatted = title.toUpperCase();

  const wrapTitleText = (
    el: React.ReactElement,
    style: Omit<PdfFieldStyleMeta, 'fontCategory' | 'editorKind' | 'uppercase'>
  ) =>
    fieldKey
      ? tagPdfField(
          fieldKey,
          {
            fontCategory,
            editorKind: 'inline',
            uppercase: true,
            ...style,
          },
          el
        )
      : el;

  const renderFormattedTitle = (
    textStyle: {
      fontSize: number;
      fontWeight: 'bold';
      color: string;
      letterSpacing: number;
      textAlign?: 'left' | 'center' | 'right';
    },
    fieldBg: string
  ) => {
    const titleEl = wrapTitleText(
      <Text style={textStyle}>{formatted}</Text>,
      {
        fontSizePt: textStyle.fontSize,
        fontWeight: 'bold',
        color: textStyle.color,
        bgColor: fieldBg,
        letterSpacingPt: textStyle.letterSpacing,
        textAlign: textStyle.textAlign,
      }
    );

    if (!isTerminal) {
      return titleEl;
    }

    return (
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text
          style={{
            fontSize: textStyle.fontSize,
            fontWeight: 'bold',
            color: textStyle.color,
            letterSpacing: textStyle.letterSpacing,
          }}
        >
          {'## '}
        </Text>
        {titleEl}
      </View>
    );
  };

  if (isPhotoHeadingStyle(headingStyle)) {
    return renderPhotoHeading({
      style: headingStyle,
      secFs,
      secRule,
      secTitleInk,
      headingFill,
      bgColor: bgColor ?? '#ffffff',
      topMargin,
      bottomMargin,
      secondAccent,
      renderTitle: renderFormattedTitle,
    });
  }

  if (headingStyle === 'solid-bar') {
    const barBg = headingFill;
    const textInk = headingInkOn(barBg, '#09090b');
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: insideGrid ? 0 : bottomMargin,
          backgroundColor: barBg,
          paddingHorizontal: 7,
          paddingVertical: 3.5,
        }}
      >
        {renderFormattedTitle(
          {
            fontSize: secFs - 0.5,
            fontWeight: 'bold',
            color: textInk,
            letterSpacing: 0.7,
          },
          barBg
        )}
      </View>
    );
  }

  if (headingStyle === 'card-legend') {
    const isPaleBadge = isLightHex(secRule);
    const badgeBg = isPaleBadge ? pillBg : headingFill;
    const textColor = isPaleBadge ? readableShade(secTitleInk, badgeBg, 3) : headingInkOn(badgeBg, '#ffffff');
    return (
      <View wrap={false} style={{ flexDirection: 'row', marginBottom: bottomMargin }}>
        <View
          style={{
            backgroundColor: badgeBg,
            paddingHorizontal: 7,
            paddingVertical: 2,
            borderRadius: 3,
          }}
        >
          {renderFormattedTitle(
            {
              fontSize: secFs - 0.5,
              fontWeight: 'bold',
              color: textColor,
              letterSpacing: 0.5,
            },
            badgeBg
          )}
        </View>
      </View>
    );
  }

  if (headingStyle === 'pill-badge') {
    return (
      <View wrap={false} style={{ flexDirection: 'row', marginTop: topMargin, marginBottom: bottomMargin }}>
        <View
          style={{
            backgroundColor: pillBg,
            paddingHorizontal: 8,
            paddingVertical: 2.5,
            borderRadius: 99,
          }}
        >
          {renderFormattedTitle(
            {
              fontSize: secFs - 0.5,
              fontWeight: 'bold',
              color: readableShade(pillInk, pillBg, 3),
              letterSpacing: 0.5,
            },
            pillBg
          )}
        </View>
      </View>
    );
  }

  if (headingStyle === 'left-bar') {
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: bottomMargin,
          borderLeftWidth: 2.5,
          borderColor: headingFill,
          paddingLeft: 6,
        }}
      >
        {renderFormattedTitle(
          {
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.5,
          },
          bgColor
        )}
      </View>
    );
  }

  if (headingStyle === 'numbered') {
    const prefix = `${String(sectionIndex).padStart(2, '0')} / `;
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: bottomMargin,
          paddingBottom: 2,
          borderBottomWidth: 1,
          borderColor: secRule,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Text style={{ fontSize: secFs, fontWeight: 'bold', color: secTitleInk }}>{prefix}</Text>
        {renderFormattedTitle(
          {
            fontSize: secFs,
            fontWeight: 'bold',
            color: readableShade(pillInk, bgColor, 3),
            letterSpacing: 0.6,
          },
          bgColor
        )}
      </View>
    );
  }

  if (headingStyle === 'double-underline') {
    return (
      <View wrap={false} style={{ marginTop: topMargin, marginBottom: bottomMargin }}>
        <View style={{ paddingBottom: 2, borderBottomWidth: 1.4, borderColor: secRule }}>
          {renderFormattedTitle(
            {
              fontSize: secFs,
              fontWeight: 'bold',
              color: secTitleInk,
              letterSpacing: 0.7,
            },
            bgColor
          )}
        </View>
        <View style={{ marginTop: 1.5, borderBottomWidth: 0.5, borderColor: secRule }} />
      </View>
    );
  }

  if (headingStyle === 'centered-rule') {
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: bottomMargin,
          paddingBottom: 2,
          borderBottomWidth: 0.9,
          borderColor: secRule,
        }}
      >
        {renderFormattedTitle(
          {
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.8,
            textAlign: 'center',
          },
          bgColor
        )}
      </View>
    );
  }

  if (headingStyle === 'top-rule') {
    return (
      <View
        wrap={false}
        style={{
          marginTop: topMargin,
          marginBottom: bottomMargin,
          paddingTop: 4,
          borderTopWidth: 1,
          borderColor: secRule,
        }}
      >
        {renderFormattedTitle(
          {
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.5,
          },
          bgColor
        )}
      </View>
    );
  }

  if (headingStyle === 'clean') {
    return (
      <View wrap={false} style={{ marginTop: topMargin, marginBottom: bottomMargin }}>
        {renderFormattedTitle(
          {
            fontSize: secFs,
            fontWeight: 'bold',
            color: secTitleInk,
            letterSpacing: 0.7,
          },
          bgColor
        )}
      </View>
    );
  }

  return (
    <View
      wrap={false}
      style={{
        marginTop: topMargin,
        marginBottom: bottomMargin,
        paddingBottom: 2,
        borderBottomWidth: tpl === 'tech-minimal' || isTwoCol ? 1.2 : 0.8,
        borderColor: secRule,
      }}
    >
      {renderFormattedTitle(
        {
          fontSize: secFs,
          fontWeight: 'bold',
          color: secTitleInk,
          letterSpacing: 0.5,
          textAlign: tpl === 'executive-serif' ? 'center' : 'left',
        },
        bgColor
      )}
    </View>
  );
}

/**
 * Characters up to which a bullet moves to the next page as a whole. The engine loses its place when
 * a row breaks over two pages and prints what follows on top of it. A bullet of this length still
 * takes less than half a page in the narrowest main column at the largest font size.
 */
const MAX_WHOLE_BULLET = 1000;

export interface BulletRowsProps {
  items?: string[];
  indexedItems?: Array<{ text: string; origIndex: number }>;
  subFs: number;
  lineH: number;
  bodyInk: string;
  marginTop?: number;
  sectionKey?: string;
  itemId?: string;
  fontCategory?: PdfFontCategory;
  bgColor?: string;
  activeHighlightIndex?: number;
}

export function BulletRows({
  items,
  indexedItems,
  subFs,
  lineH,
  bodyInk,
  marginTop = 2,
  sectionKey,
  itemId,
  fontCategory = 'sans',
  bgColor = '#ffffff',
  activeHighlightIndex,
}: BulletRowsProps) {
  const indexed =
    indexedItems ??
    (items || [])
      .map((text, origIndex) => ({ text, origIndex }))
      .filter(({ text, origIndex }) => (text && text.trim().length > 0) || origIndex === activeHighlightIndex);

  if (indexed.length === 0) return null;

  return (
    <View style={{ marginTop, gap: 2 }}>
      {indexed.map(({ text, origIndex }) => {
        const displayText = text && text.trim().length > 0 ? text : '\u00A0';
        const bulletTextEl = (
          <Text
            style={{
              flex: 1,
              fontSize: subFs,
              lineHeight: lineH,
              color: bodyInk,
              textAlign: 'left',
              minOrphanLines: 2,
              minWidowLines: 2,
            }}
          >
            {displayText}
          </Text>
        );
        return (
          <View
            key={origIndex}
            wrap={displayText.length <= (hasWideText(displayText) ? MAX_WHOLE_BULLET / 2 : MAX_WHOLE_BULLET) ? false : undefined}
            style={{ flexDirection: 'row', gap: 5, paddingLeft: 4 }}
          >
            <Text style={{ fontSize: subFs, color: bodyInk }}>•</Text>
            {sectionKey && itemId
              ? tagPdfField(
                  pdfFieldKeys.itemHighlight(sectionKey, itemId, origIndex),
                  {
                    fontCategory,
                    fontSizePt: subFs,
                    color: bodyInk,
                    bgColor,
                    textAlign: 'left',
                    lineHeight: lineH,
                    multiline: true,
                    editorKind: 'inline',
                  },
                  bulletTextEl
                )
              : bulletTextEl}
          </View>
        );
      })}
    </View>
  );
}

export function renderSkillPills({
  items,
  subFs,
  bg,
  ink,
}: {
  items: string[];
  subFs: number;
  bg: string;
  ink: string;
}): React.ReactElement {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginTop: 2 }}>
      {items.map((kw, idx) => (
        <View
          key={`${kw}-${idx}`}
          style={{
            backgroundColor: bg,
            paddingHorizontal: 5.5,
            paddingVertical: 1.5,
            borderRadius: 99,
          }}
        >
          <Text style={{ fontSize: Math.max(7.5, subFs - 0.8), color: ink }}>{kw}</Text>
        </View>
      ))}
    </View>
  );
}

export function renderSkillBar({
  name,
  keywords,
  level,
  levelLabel,
  subFs,
  lineH,
  bodyInk,
  subInk,
  barFill,
  barTrack,
}: {
  name: string;
  keywords: string[];
  /** Without one there is no bar: nobody said how good the person is at it. */
  level?: number;
  levelLabel?: string;
  subFs: number;
  lineH: number;
  bodyInk: string;
  subInk: string;
  barFill: string;
  barTrack: string;
}): React.ReactElement {
  const fillPct = `${Math.max(15, Math.min(100, (level ?? 0) * 20))}%`;
  const headingLabel = name || keywords[0] || 'Competency';
  const subText = keywords.join(', ');

  return (
    <View wrap={false}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: 6,
        }}
      >
        <Text
          style={{
            flex: 1,
            fontSize: subFs,
            fontWeight: 'bold',
            color: bodyInk,
          }}
        >
          {headingLabel}
        </Text>
        <Text
          style={{
            fontSize: Math.max(7, subFs - 1),
            color: subInk,
          }}
        >
          {level === undefined ? '' : levelLabel}
        </Text>
      </View>
      {level === undefined ? null : (
        <View
          style={{
            height: 4,
            borderRadius: 2,
            backgroundColor: barTrack,
            marginTop: 2.5,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: 4,
              width: fillPct,
              borderRadius: 2,
              backgroundColor: barFill,
            }}
          />
        </View>
      )}
      {subText ? (
        <Text
          style={{
            fontSize: Math.max(7.5, subFs - 0.8),
            color: subInk,
            marginTop: 2,
            lineHeight: lineH,
          }}
        >
          {subText}
        </Text>
      ) : null}
    </View>
  );
}

export function renderSkillDots({
  name,
  keywords,
  level,
  subFs,
  lineH,
  bodyInk,
  subInk,
  barFill,
  barTrack,
  shape = 'dot',
}: {
  name: string;
  keywords: string[];
  /** Without one there are no dots. */
  level?: number;
  subFs: number;
  lineH: number;
  bodyInk: string;
  subInk: string;
  barFill: string;
  barTrack: string;
  shape?: 'dot' | 'star';
}): React.ReactElement {
  const headingLabel = name || keywords[0] || 'Competency';
  const subText = keywords.join(', ');
  const starSize = 7.5;

  return (
    <View wrap={false}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Text
          style={{
            flex: 1,
            fontSize: subFs,
            fontWeight: 'bold',
            color: bodyInk,
          }}
        >
          {headingLabel}
        </Text>
        <View style={{ flexDirection: 'row', gap: shape === 'star' ? 1.5 : 2.5, alignItems: 'center' }}>
          {(level === undefined ? [] : [0, 1, 2, 3, 4]).map((dotIdx) =>
            shape === 'star' ? (
              <Svg key={dotIdx} width={starSize} height={starSize} viewBox="0 0 20 20">
                <polygon points={starPolygonPoints(10, 10, 10)} fill={dotIdx < (level ?? 0) ? barFill : barTrack} />
              </Svg>
            ) : (
            <View
              key={dotIdx}
              style={{
                width: 5.5,
                height: 5.5,
                borderRadius: 99,
                backgroundColor: dotIdx < (level ?? 0) ? barFill : barTrack,
              }}
            />
            )
          )}
        </View>
      </View>
      {subText ? (
        <Text
          style={{
            fontSize: Math.max(7.5, subFs - 0.8),
            color: subInk,
            marginTop: 1.5,
            lineHeight: lineH,
          }}
        >
          {subText}
        </Text>
      ) : null}
    </View>
  );
}

export function renderTimelineEntry({
  children,
  accent,
  marginBottom,
  wrap,
  continuation = false,
}: {
  children: React.ReactElement;
  accent: string;
  marginBottom: number;
  wrap?: boolean;
  continuation?: boolean;
}): React.ReactElement {
  return (
    <View
      wrap={wrap}
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        marginBottom,
      }}
    >
      <View style={{ width: 11, alignItems: 'center' }}>
        {!continuation ? (
          <View
            style={{
              width: 5,
              height: 5,
              borderRadius: 99,
              backgroundColor: accent,
              marginTop: 3.5,
            }}
          />
        ) : null}
        <View
          style={{
            width: 1,
            flex: 1,
            backgroundColor: accent,
            marginTop: continuation ? 0 : 2,
          }}
        />
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}
