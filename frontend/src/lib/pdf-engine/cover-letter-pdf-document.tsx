/**
 * @file cover-letter-pdf-document.tsx
 * @description Single Source of Truth Cover Letter PDF Document rendered 100% on the Frontend
 * via `@formepdf/react` + `@formepdf/core` WASM.
 */

import React from 'react';
import { Document, Page, View, Text } from '@formepdf/react';
import type { FontRegistration } from '@formepdf/react';
import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import {
  detectCjkFontPack,
  renderElementToPdfBlob,
  combinedPdfFonts,
  type PdfFontCategory,
} from './forme-client';
import { packContactLines } from './contact-layout';
import { readableShade } from './template-colors';

export interface CoverLetterTreeProps {
  letter: CoverLetterDetail;
  fontCategory: PdfFontCategory;
  fontFamily: string;
  fonts: FontRegistration[];
}

export function CoverLetterTree({ letter, fontCategory, fontFamily, fonts }: CoverLetterTreeProps) {
  const c = letter.content;
  const design = letter.designConfig;
  const paperSize = design?.paperSize === 'letter' ? 'Letter' : 'A4';
  const pageWidthPt = paperSize === 'Letter' ? 612 : 595.28;
  const marginPt = Math.round((design?.marginMm ?? 20) * 2.83465);
  const contentWidthPt = pageWidthPt - marginPt * 2;
  const baseFs = design?.fontSize ?? 10.5;
  const accent =
    design?.primaryColor && /^#[0-9a-fA-F]{6}$/.test(design.primaryColor)
      ? design.primaryColor
      : '#1e293b';
  // The line keeps the colour as picked; small text takes its nearest readable shade.
  const accentInk = readableShade(accent, '#ffffff', 4.5);

  const senderContacts = [
    c.sender.email,
    c.sender.phone,
    c.sender.location,
    c.sender.website,
  ].filter(Boolean);
  const senderContactLines = packContactLines(senderContacts, {
    maxWidthPt: contentWidthPt,
    fontSize: 9.5,
    fontCategory,
    separator: '  ·  ',
  });

  const nonEmptyParagraphs = c.paragraphs.filter((p) => p.trim());
  const firstParagraph = nonEmptyParagraphs[0];
  const restParagraphs = nonEmptyParagraphs.slice(1);
  const glueFirstParagraph = Boolean(firstParagraph && firstParagraph.length <= 450);

  return (
    <Document
      // Not the name the letter has in EzCV: whoever gets the file can read this.
      title={c.subject || c.sender.fullName || 'Cover Letter'}
      author={c.sender.fullName || 'Candidate'}
      creator="EzCV by Kassa"
      tagged
      fonts={fonts}
      style={{
        fontFamily,
        fontSize: baseFs,
        color: '#111827',
        lineHeight: 1.5,
        minOrphanLines: 2,
        minWidowLines: 2,
      }}
    >
      <Page size={paperSize} margin={marginPt} style={{ backgroundColor: '#ffffff' }}>
        <View
          wrap={false}
          style={{
            borderBottomWidth: 1.5,
            borderColor: accent,
            paddingBottom: 12,
            marginBottom: 16,
          }}
        >
          {c.sender.fullName ? (
            <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#111827' }}>{c.sender.fullName}</Text>
          ) : null}
          {c.sender.title ? (
            <Text style={{ fontSize: 11, fontWeight: 'bold', color: accentInk, marginTop: 2 }}>
              {c.sender.title}
            </Text>
          ) : null}
          {senderContactLines.length > 0 ? (
            <View style={{ marginTop: 4 }}>
              {senderContactLines.map((lineItems, idx) => (
                <Text key={idx} style={{ fontSize: 9.5, color: '#4b5563' }}>
                  {lineItems.join('  ·  ')}
                </Text>
              ))}
            </View>
          ) : null}
        </View>

        {c.date ? (
          <Text style={{ fontSize: 9.5, color: '#6b7280', marginBottom: 12 }}>{c.date}</Text>
        ) : null}

        <View wrap={false} style={{ marginBottom: 14 }}>
          {c.recipient.name ? (
            <Text style={{ fontWeight: 'bold' }}>{c.recipient.name}</Text>
          ) : null}
          {c.recipient.title ? <Text>{c.recipient.title}</Text> : null}
          {c.recipient.company ? <Text>{c.recipient.company}</Text> : null}
          {c.recipient.address ? (
            <Text style={{ color: '#4b5563' }}>{c.recipient.address}</Text>
          ) : null}
        </View>

        {(c.subject || c.greeting || (glueFirstParagraph && firstParagraph)) ? (
          <View wrap={false}>
            {c.subject ? (
              <Text style={{ fontWeight: 'bold', color: accentInk, marginBottom: 12 }}>
                RE: {c.subject}
              </Text>
            ) : null}

            {c.greeting ? <Text style={{ marginBottom: 10 }}>{c.greeting}</Text> : null}

            {glueFirstParagraph && firstParagraph ? (
              <Text style={{ marginBottom: 10, textAlign: 'justify' }}>
                {firstParagraph}
              </Text>
            ) : null}
          </View>
        ) : null}

        {!glueFirstParagraph && firstParagraph ? (
          <Text style={{ marginBottom: 10, textAlign: 'justify' }}>{firstParagraph}</Text>
        ) : null}

        {restParagraphs.map((p, idx) => (
          <Text key={idx} style={{ marginBottom: 10, textAlign: 'justify' }}>
            {p}
          </Text>
        ))}

        <View wrap={false} style={{ marginTop: 10 }}>
          {c.signOff ? <Text>{c.signOff}</Text> : null}
          <Text style={{ fontWeight: 'bold', marginTop: 18 }}>{c.sender.fullName}</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function generateCoverLetterPdfBlob(letter: CoverLetterDetail, signal?: AbortSignal): Promise<Blob> {
  const fontCat: PdfFontCategory = letter.designConfig?.fontFamily || 'serif';
  const preferredLang =
    letter.designConfig?.documentLanguage && letter.designConfig.documentLanguage !== 'auto'
      ? letter.designConfig.documentLanguage
      : undefined;
  const cjkPack = detectCjkFontPack(JSON.stringify(letter.content), preferredLang);
  const { fontFamily, fonts } = combinedPdfFonts(fontCat, cjkPack);
  return renderElementToPdfBlob(
    <CoverLetterTree
      letter={letter}
      fontCategory={fontCat}
      fontFamily={fontFamily}
      fonts={fonts}
    />,
    signal
  );
}
