/**
 * Section heading styles added for the photo templates: a pill followed by a hairline,
 * a filled circle badge, a title followed by a hairline, and a short accent underline.
 */

import React from 'react';
import { View } from '@formepdf/react';
import { headingInkOn } from './template-colors';
import { readableTracking } from './photo-shapes';

export type PhotoHeadingStyle = 'pill-rule' | 'dot-badge' | 'trailing-rule' | 'underline-short';

export function isPhotoHeadingStyle(style: string | undefined): style is PhotoHeadingStyle {
  return style === 'pill-rule' || style === 'dot-badge' || style === 'trailing-rule' || style === 'underline-short';
}

export interface PhotoHeadingInput {
  style: PhotoHeadingStyle;
  secFs: number;
  secRule: string;
  secTitleInk: string;
  /** Colour of pills, dots and short rules. */
  headingFill: string;
  bgColor: string;
  topMargin: number;
  bottomMargin: number;
  secondAccent?: string;
  /** Builds the tagged title text with the given text style and field background. */
  renderTitle: (
    textStyle: { fontSize: number; fontWeight: 'bold'; color: string; letterSpacing: number },
    fieldBg: string
  ) => React.ReactNode;
}

export function renderPhotoHeading(input: PhotoHeadingInput): React.ReactElement {
  const { style, secFs, secRule, secTitleInk, headingFill, bgColor, topMargin, bottomMargin, renderTitle } = input;
  // Wide tracking would make extracted text read letter by letter (see readableTracking).
  const title: PhotoHeadingInput['renderTitle'] = (textStyle, fieldBg) =>
    renderTitle({ ...textStyle, letterSpacing: readableTracking(textStyle.fontSize, textStyle.letterSpacing) }, fieldBg);

  if (style === 'pill-rule') {
    const pillInk = headingInkOn(headingFill, '#111827');
    return (
      <View wrap={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: topMargin, marginBottom: bottomMargin }}>
        <View style={{ backgroundColor: headingFill, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 2.5 }}>
          {title({ fontSize: secFs - 0.8, fontWeight: 'bold', color: pillInk, letterSpacing: 0.8 }, headingFill)}
        </View>
        <View style={{ flex: 1, height: 0.8, backgroundColor: secRule }} />
      </View>
    );
  }

  if (style === 'dot-badge') {
    const dot = secFs + 1;
    return (
      <View
        wrap={false}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          marginTop: topMargin,
          marginBottom: bottomMargin,
          paddingBottom: 3,
          borderBottomWidth: 0.8,
          borderColor: secRule,
        }}
      >
        <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: headingFill }} />
        {title({ fontSize: secFs, fontWeight: 'bold', color: secTitleInk, letterSpacing: 0.7 }, bgColor)}
      </View>
    );
  }

  if (style === 'trailing-rule') {
    return (
      <View wrap={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: topMargin, marginBottom: bottomMargin }}>
        {title({ fontSize: secFs, fontWeight: 'bold', color: secTitleInk, letterSpacing: 1.4 }, bgColor)}
        <View style={{ flex: 1, height: 0.7, backgroundColor: secRule }} />
      </View>
    );
  }

  return (
    <View wrap={false} style={{ marginTop: topMargin, marginBottom: bottomMargin }}>
      {title({ fontSize: secFs, fontWeight: 'bold', color: secTitleInk, letterSpacing: 1 }, bgColor)}
      <View style={{ width: 30, height: 2.4, marginTop: 2.5, backgroundColor: input.secondAccent || headingFill }} />
    </View>
  );
}
