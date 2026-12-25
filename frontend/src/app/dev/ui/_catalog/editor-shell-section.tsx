'use client';

import { useState } from 'react';
import { Download, EllipsisVertical, Eye, LayoutTemplate, Palette, PenLine, ShieldCheck, Sparkles, Undo2 } from 'lucide-react';

import { Button } from '@/components/button';
import { EditorBanner, EditorNotice } from '@/components/editor-notice';
import { EditorShell, EditorTopBar, SaveStatus, type EditorMode } from '@/components/editor-shell';
import { Fab } from '@/components/fab';
import { IconButton } from '@/components/icon-button';
import { TextField } from '@/components/text-field';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

type Mode = 'edit' | 'templates' | 'design' | 'ai' | 'check';

const MODES: EditorMode<Mode>[] = [
  { id: 'edit', label: 'Soạn', icon: <PenLine /> },
  { id: 'templates', label: 'Mẫu CV', shortLabel: 'Mẫu', icon: <LayoutTemplate /> },
  { id: 'design', label: 'Thiết kế', icon: <Palette /> },
  { id: 'ai', label: 'Trợ lý AI', shortLabel: 'AI', icon: <Sparkles /> },
  { id: 'check', label: 'Kiểm tra', icon: <ShieldCheck /> },
];

const SAVE_STATES = {
  saved: 'Đã lưu',
  saving: 'Đang lưu',
  local: 'Chỉ lưu trên máy này',
  error: 'Chưa lưu được',
} as const;
type SaveState = keyof typeof SAVE_STATES;
const STATES = Object.keys(SAVE_STATES) as SaveState[];

const BACK = { href: '/dev/ui#editor-shell', label: 'Về Tài liệu' };

function EditorDemo() {
  const [mode, setMode] = useState<Mode>('edit');
  const [isPreview, setPreview] = useState(false);
  const [save, setSave] = useState<SaveState>('saved');
  const [isLong, setLong] = useState(false);
  const [isFull, setFull] = useState(false);
  const [hasBanner, setBanner] = useState(false);

  return (
    <>
      <div className={styles.row}>
        <Button variant="tonal" onPress={() => setSave(STATES[(STATES.indexOf(save) + 1) % STATES.length])}>
          Đổi trạng thái lưu
        </Button>
        <Button variant="tonal" onPress={() => setLong(!isLong)}>
          Tên dài
        </Button>
        <Button variant="tonal" onPress={() => setBanner(!hasBanner)}>
          Bật/tắt thông báo
        </Button>
        <Button variant="tonal" onPress={() => setPreview(!isPreview)}>
          Chỉ xem CV
        </Button>
        <Button variant="tonal" onPress={() => setFull(true)}>
          Toàn màn hình
        </Button>
      </div>
      <div className={styles.row} lang="vi">
        {STATES.map((state) => (
          <SaveStatus key={state} state={state} label={SAVE_STATES[state]} retryLabel="Thử lại" onRetry={() => {}} />
        ))}
      </div>
      <div className={isFull ? styles.editorFull : styles.editorFrame} lang="vi">
        <EditorShell
          modes={MODES}
          activeMode={mode}
          onModeChange={(next) => {
            setMode(next);
            setPreview(false);
          }}
          modesLabel="Chế độ soạn"
          back={BACK}
          view={isPreview ? 'preview' : 'both'}
          splitStorageKey="ezcv_catalog_split_ratio"
          splitterLabel="Đổi độ rộng khung soạn"
          banner={
            hasBanner ? (
              <p role="alert">
                Trợ lý vừa sửa CV này.{' '}
                <Button variant="text" onPress={() => setBanner(false)}>
                  Đóng
                </Button>
              </p>
            ) : null
          }
          topBar={
            <EditorTopBar
              back={BACK}
              title={<h3>{isLong ? 'BackendEngineerKhôngCóDấuCáchNàoCả–Shopee2026' : 'Backend Engineer – Shopee'}</h3>}
              status={
                <SaveStatus
                  state={save}
                  label={SAVE_STATES[save]}
                  retryLabel="Thử lại"
                  onRetry={() => setSave('saving')}
                />
              }
              actions={
                <>
                  <IconButton aria-label="Hoàn tác">
                    <Undo2 />
                  </IconButton>
                  <IconButton aria-label="Tải PDF" variant="filled">
                    <Download />
                  </IconButton>
                  <IconButton aria-label="Thêm">
                    <EllipsisVertical />
                  </IconButton>
                </>
              }
            />
          }
          panel={
            <div className={styles.editorRows}>
              <output>Chế độ: {mode}</output>
              {isFull ? (
                <Button variant="text" onPress={() => setFull(false)}>
                  Thu nhỏ
                </Button>
              ) : null}
              {Array.from({ length: 12 }, (_, index) => (
                <TextField key={index} label={`Mục ${index + 1}`} />
              ))}
            </div>
          }
          preview={<div className={styles.editorPaper}>Bản xem trước</div>}
          mobileFab={
            <Fab
              variant="filled"
              icon={<Eye />}
              label={isPreview ? 'Sửa CV' : 'Xem CV'}
              onPress={() => setPreview(!isPreview)}
            />
          }
        />
      </div>
    </>
  );
}

export function EditorShellSection() {
  return (
    <CatalogSection id="editor-shell" title="Editor shell">
      <EditorDemo />
      <div lang="vi">
        <EditorBanner text="CV này đã được thay đổi ở nơi khác.">
          <Button variant="tonal">Dùng bản kia</Button>
        </EditorBanner>
        <EditorNotice title="Không mở được CV này" text="Kết nối đang gặp lỗi. Hãy thử lại sau ít phút.">
          <Button>Thử lại</Button>
          <Button variant="text">Về Tài liệu</Button>
        </EditorNotice>
      </div>
    </CatalogSection>
  );
}
