'use client';

import { useState } from 'react';
import { AlignLeft, CheckCheck, Eye, FileText, LayoutGrid, List, Mail, Plus, Sparkles } from 'lucide-react';

import { Chip, FilterChip, InputChip } from '@/components/chip';
import { SegmentedButton } from '@/components/segmented-button';
import { TabList, TabPanel, Tabs } from '@/components/tabs';
import { STATUS_ROLES } from '@/lib/status-role';

import { CatalogSection } from './catalog-section';
import styles from './catalog.module.css';

const FILTERS = [
  { id: 'all', label: 'All', icon: <AlignLeft />, count: 4 },
  { id: 'missing', label: 'Missing', icon: <Plus />, count: 3 },
  { id: 'review', label: 'Review', icon: <Eye />, count: 2 },
  { id: 'done', label: 'Done', icon: <CheckCheck />, count: 3 },
];

const VIEWS = [
  { id: 'grid', label: 'Grid view', icon: <LayoutGrid />, isIconOnly: true },
  { id: 'list', label: 'List view', icon: <List />, isIconOnly: true },
];

const TAB_ITEMS = [
  { id: 'cv', label: 'CV', icon: <FileText />, count: 4 },
  { id: 'letters', label: 'Thư xin việc', icon: <Mail />, count: 1 },
  { id: 'ai', label: 'AI', icon: <Sparkles /> },
];

const LONG_VIETNAMESE = 'Tải xuống bản CV tiếng Việt đã chỉnh sửa gần nhất của bạn';

export function SelectionSection() {
  const [filter, setFilter] = useState(['all']);
  const [views, setViews] = useState(['grid']);
  const [formats, setFormats] = useState<string[]>([]);
  const [skills, setSkills] = useState(['React', 'TypeScript', 'Quản lý dự án']);
  const [presses, setPresses] = useState(0);
  const press = () => setPresses((count) => count + 1);

  return (
    <>
      <CatalogSection id="segmented" title="Segmented button">
        <SegmentedButton aria-label="Filter strings" items={FILTERS} selectedKeys={filter} onSelectionChange={setFilter} />
        <div className={styles.row}>
          <SegmentedButton aria-label="View" items={VIEWS} selectedKeys={views} onSelectionChange={setViews} />
        </div>
        <SegmentedButton
          aria-label="Formats"
          selectionMode="multiple"
          disallowEmptySelection={false}
          items={[
            { id: 'pdf', label: 'PDF' },
            { id: 'docx', label: 'DOCX' },
            { id: 'txt', label: 'Văn bản thuần' },
          ]}
          selectedKeys={formats}
          onSelectionChange={setFormats}
        />
        <SegmentedButton
          aria-label="One segment disabled"
          items={[
            { id: 'pdf', label: 'PDF' },
            { id: 'docx', label: 'DOCX', isDisabled: true },
            { id: 'txt', label: 'TXT' },
          ]}
          selectedKeys={['pdf']}
          onSelectionChange={() => {}}
        />
        <SegmentedButton
          aria-label="All disabled"
          isDisabled
          items={VIEWS}
          selectedKeys={['grid']}
          onSelectionChange={() => {}}
        />
        <output>
          Filter: {filter.join()} · View: {views.join()} · Formats: {formats.join() || 'none'}
        </output>
      </CatalogSection>

      <CatalogSection id="chips" title="Chips">
        <h3 className={styles.groupTitle}>Assist, suggestion, disabled</h3>
        <div className={styles.row}>
          <Chip icon={<Sparkles />} onPress={press}>
            Chấm điểm ngay
          </Chip>
          <Chip variant="suggestion" onPress={press}>
            Thêm kỹ năng
          </Chip>
          <Chip icon={<Sparkles />} isDisabled>
            Disabled
          </Chip>
          <Chip status="success" isDisabled>
            Disabled status
          </Chip>
        </div>
        <div className={styles.row}>
          {STATUS_ROLES.map((status) => (
            <Chip key={status} status={status} onPress={press}>
              {status}
            </Chip>
          ))}
        </div>
        <output>Chip presses: {presses}</output>

        <h3 className={styles.groupTitle}>Filter: off, on, disabled</h3>
        <div className={styles.row}>
          <FilterChip icon={<FileText />} count={4}>
            CV
          </FilterChip>
          <FilterChip icon={<Mail />} count={1} defaultSelected>
            Thư
          </FilterChip>
          <FilterChip>Công khai</FilterChip>
          <FilterChip isDisabled>Disabled</FilterChip>
          <FilterChip isDisabled defaultSelected>
            Disabled on
          </FilterChip>
        </div>

        <h3 className={styles.groupTitle}>Input</h3>
        <div className={styles.row}>
          {skills.map((skill) => (
            <InputChip
              key={skill}
              removeLabel={`Remove ${skill}`}
              onRemove={() => setSkills((current) => current.filter((item) => item !== skill))}
            >
              {skill}
            </InputChip>
          ))}
        </div>

        <h3 className={styles.groupTitle}>Long labels in 280px</h3>
        <div className={styles.narrow} lang="vi">
          <Chip icon={<Sparkles />} onPress={press}>
            {LONG_VIETNAMESE}
          </Chip>
          <FilterChip count={12}>{LONG_VIETNAMESE}</FilterChip>
          <InputChip removeLabel="Remove long label" onRemove={() => {}}>
            {LONG_VIETNAMESE}
          </InputChip>
        </div>
      </CatalogSection>

      <CatalogSection id="tabs" title="Tabs">
        {(['primary', 'secondary'] as const).map((variant) => (
          <Tabs key={variant}>
            <TabList aria-label={`Documents, ${variant}`} variant={variant} items={TAB_ITEMS} />
            {TAB_ITEMS.map((item) => (
              <TabPanel key={item.id} id={item.id}>
                Panel: {item.label}
              </TabPanel>
            ))}
          </Tabs>
        ))}
        <Tabs>
          <TabList
            aria-label="One tab disabled"
            items={TAB_ITEMS.map((item) => ({ ...item, isDisabled: item.id === 'letters' }))}
          />
          {TAB_ITEMS.map((item) => (
            <TabPanel key={item.id} id={item.id}>
              Panel: {item.label}
            </TabPanel>
          ))}
        </Tabs>
      </CatalogSection>
    </>
  );
}
