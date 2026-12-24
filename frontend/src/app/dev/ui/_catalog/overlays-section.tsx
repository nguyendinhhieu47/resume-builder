'use client';

import { useState } from 'react';
import { Copy, EllipsisVertical, FileText, Pencil, Share2, Trash2 } from 'lucide-react';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { AlertDialog, Dialog, type DialogSize } from '@/components/dialog';
import { IconButton } from '@/components/icon-button';
import { MenuButton, type MenuEntry } from '@/components/menu';
import { Popover } from '@/components/popover';
import { Select } from '@/components/select';
import { Sheet } from '@/components/sheet';
import { TextField } from '@/components/text-field';
import { RichTooltip, Tooltip } from '@/components/tooltip';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

const LONG_TITLE = 'Xác nhận xoá bản sơ yếu lý lịch tiếng Việt đã chỉnh sửa gần nhất';
const PARAGRAPHS = Array.from(
  { length: 24 },
  (_, i) => `${i + 1}. Nội dung dài để kiểm tra phần giữa cuộn được còn tiêu đề và nút thì đứng yên.`,
);

const SORTS = [
  { id: 'newest', label: 'Mới nhất' },
  { id: 'name', label: 'Tên' },
];

type Open = { kind: 'dialog'; size: DialogSize; long?: boolean; full?: boolean } | 'alert' | 'bottom' | 'right' | null;

export function OverlaysSection() {
  const [open, setOpen] = useState<Open>(null);
  const [sort, setSort] = useState('newest');
  const [last, setLast] = useState('');
  const close = () => setOpen(null);
  const onOpenChange = (isOpen: boolean) => {
    if (!isOpen) close();
  };
  const dialog = typeof open === 'object' && open?.kind === 'dialog' ? open : null;

  const sortGroup: MenuEntry = {
    id: 'sort',
    kind: 'radio-group',
    label: 'Sắp xếp theo',
    value: sort,
    options: SORTS,
    onChange: setSort,
  };
  const items: MenuEntry[] = [
    { id: 'rename', label: 'Đổi tên', icon: <Pencil />, onAction: () => setLast('rename') },
    { id: 'copy', label: 'Nhân bản', icon: <Copy />, description: 'Tạo một bản sao', onAction: () => setLast('copy') },
    { id: 'share', label: 'Chia sẻ', icon: <Share2 />, isDisabled: true },
    { id: 'templates', label: 'Xem mẫu CV', icon: <FileText />, href: '/templates' },
    { id: 'line-1', kind: 'divider' },
    sortGroup,
    { id: 'line-2', kind: 'divider' },
    { id: 'delete', label: 'Xoá', icon: <Trash2 />, isDanger: true, onAction: () => setOpen('alert') },
  ];

  return (
    <CatalogSection id="overlays" title="Dialogs, sheets, menus, tooltips">
      <div className={styles.row} lang="vi">
        {(['s', 'm', 'l'] as const).map((size) => (
          <Button key={size} variant="tonal" onPress={() => setOpen({ kind: 'dialog', size })}>
            Hộp thoại {size}
          </Button>
        ))}
        <Button variant="tonal" onPress={() => setOpen({ kind: 'dialog', size: 'm', long: true, full: true })}>
          Dài, toàn màn hình trên điện thoại
        </Button>
        <Button variant="outlined" onPress={() => setOpen('alert')}>
          Cảnh báo
        </Button>
        <Button variant="outlined" onPress={() => setOpen('bottom')}>
          Tấm dưới
        </Button>
        <Button variant="outlined" onPress={() => setOpen('right')}>
          Tấm bên phải
        </Button>
      </div>

      <div className={styles.row} lang="vi">
        <MenuButton
          trigger={
            <IconButton aria-label="Tuỳ chọn CV">
              <EllipsisVertical />
            </IconButton>
          }
          aria-label="Thao tác với CV"
          items={items}
        />
        <MenuButton
          trigger={<Button variant="outlined">Sắp xếp: {SORTS.find((option) => option.id === sort)?.label}</Button>}
          aria-label="Sắp xếp"
          items={[sortGroup]}
        />
        <Popover
          trigger={<Button variant="text">Mở popover</Button>}
          aria-label="Thông tin bản lưu"
          placement="bottom start"
        >
          <p>Đã lưu lúc 10:30.</p>
          <Button variant="text">Xem lịch sử</Button>
        </Popover>
        <Tooltip content="Nhân bản CV này">
          <IconButton aria-label="Nhân bản">
            <Copy />
          </IconButton>
        </Tooltip>
        <RichTooltip
          title="Điểm ATS là gì?"
          content="Ước lượng mức độ phần mềm lọc hồ sơ đọc được CV của bạn."
          triggerLabel="Giải thích điểm ATS"
        />
        <RichTooltip content="Không có tiêu đề: popover mang tên của nút." triggerLabel="Giải thích thêm" />
        <span>
          Sắp xếp: {sort}. Vừa chọn: {last || '—'}
        </span>
      </div>

      <div className={styles.phone} lang="vi">
        <TextField
          label="Có menu ở cuối ô"
          trailing={
            <MenuButton
              trigger={
                <IconButton aria-label="Tuỳ chọn ô">
                  <EllipsisVertical />
                </IconButton>
              }
              aria-label="Thao tác với ô"
              items={items}
            />
          }
        />
      </div>

      <Dialog
        title={dialog?.long ? LONG_TITLE : 'Đổi tên CV'}
        icon={<Pencil />}
        size={dialog?.size}
        fullScreenOnMobile={dialog?.full}
        isOpen={dialog !== null}
        onOpenChange={onOpenChange}
        closeLabel="Đóng"
        actions={
          <>
            <Button variant="text" onPress={close}>
              Huỷ
            </Button>
            <Button onPress={close}>Lưu</Button>
          </>
        }
      >
        <div className={styles.phone}>
          <TextField label="Tên" defaultValue="CV của tôi" />
          <Select
            label="Ngôn ngữ"
            placeholder="Chọn"
            items={[
              { id: 'vi', label: 'Tiếng Việt' },
              { id: 'en', label: 'Tiếng Anh' },
            ]}
            selectedKey="vi"
            onSelectionChange={() => {}}
          />
          {dialog?.long ? PARAGRAPHS.map((text) => <p key={text}>{text}</p>) : null}
        </div>
      </Dialog>

      <AlertDialog
        title={LONG_TITLE}
        size="s"
        isOpen={open === 'alert'}
        onOpenChange={onOpenChange}
        closeLabel="Đóng"
        actions={
          <>
            <Button variant="text" onPress={close}>
              Huỷ
            </Button>
            <Button variant="tonal" icon={<Trash2 />} onPress={close}>
              Xoá
            </Button>
          </>
        }
      >
        Bạn không thể hoàn tác thao tác này.
      </AlertDialog>

      <Sheet title="Bộ lọc" isOpen={open === 'bottom'} onOpenChange={onOpenChange} closeLabel="Đóng">
        {PARAGRAPHS.slice(0, 6).map((text) => (
          <p key={text}>{text}</p>
        ))}
      </Sheet>
      <Sheet
        side="right"
        title="Shopee"
        subtitle="Backend Engineer · 35–50 tr"
        leading={<Avatar name="Shopee" />}
        isOpen={open === 'right'}
        onOpenChange={onOpenChange}
        closeLabel="Đóng"
      >
        {PARAGRAPHS.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </Sheet>
    </CatalogSection>
  );
}
