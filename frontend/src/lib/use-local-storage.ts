/**
 * @file use-local-storage.ts
 * @description Hydration-safe local storage hook with optional Zod schema contract validation.
 * Prevents SSR hydration mismatches by returning initialValue on first render and syncing safely on mount.
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import { z } from 'zod';

/**
 * Custom hook to safely interact with window.localStorage in Next.js App Router.
 *
 * @param key - The localStorage storage key
 * @param initialValue - Fallback initial value before hydration
 * @param schema - Optional Zod schema from src/contracts/ to validate parsed data
 * @returns [storedValue, setValue, isHydrated]
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  schema?: z.ZodType<T>
) {
  // 1. Luôn khởi tạo bằng initialValue để khớp 100% giữa Server và lần render đầu của Client
  const [storedValue, setStoredValue] = useState<T>(initialValue);
  const [isHydrated, setIsHydrated] = useState(false);

  // 2. Chỉ đọc từ localStorage sau khi Component đã mount xuống trình duyệt
  useEffect(() => {
    try {
      const item = window.localStorage.getItem(key);
      if (item) {
        const parsed = JSON.parse(item);
        // Nếu có truyền schema từ src/contracts/, kiểm tra xem dữ liệu cũ trong máy có hợp lệ không
        const validData = schema ? schema.parse(parsed) : (parsed as T);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setStoredValue(validData);
      }
    } catch (error) {
      console.warn(`[localStorage] Dữ liệu tại key "${key}" không hợp lệ hoặc đã cũ, dùng giá trị mặc định.`, error);
      window.localStorage.removeItem(key);
    } finally {
      setIsHydrated(true);
    }
  }, [key, schema]);

  // 3. Hàm cập nhật đồng bộ cả State lẫn localStorage
  const setValue = useCallback(
    (value: T | ((val: T) => T)) => {
      try {
        setStoredValue((prev) => {
          const valueToStore = value instanceof Function ? value(prev) : value;
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(key, JSON.stringify(valueToStore));
          }
          return valueToStore;
        });
      } catch (error) {
        console.error(`[localStorage] Không thể lưu key "${key}":`, error);
      }
    },
    [key]
  );

  return [storedValue, setValue, isHydrated] as const;
}
