"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

type LocationOption = { id: string; name: string };

const API_BASE = "/api/locations";

function parseOptions(raw: unknown): LocationOption[] {
  const rows = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { data?: unknown }).data)
      ? (raw as { data: unknown[] }).data
      : [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    if (typeof item.id !== "string" && typeof item.id !== "number") return [];
    if (typeof item.name !== "string") return [];
    return [{ id: String(item.id), name: item.name }];
  });
}

function readCache(key: string): LocationOption[] {
  try {
    if (typeof window === "undefined") return [];
    const value = window.localStorage.getItem(`racik-location:${key}`);
    return value ? parseOptions(JSON.parse(value)) : [];
  } catch {
    return [];
  }
}

function writeCache(key: string, options: LocationOption[]) {
  try {
    window.localStorage.setItem(`racik-location:${key}`, JSON.stringify(options));
  } catch {
    // The picker can still use options kept in component state.
  }
}

const inputClass =
  "mt-1 h-10 w-full rounded-lg border border-[#d9c8bc] bg-white pl-3 pr-9 text-[12.5px] font-medium text-ink outline-none transition placeholder:text-[#9b897d] focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-[#faf7f5] disabled:opacity-60";

function Combobox({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  loading = false,
}: {
  id: string;
  value: string;
  options: LocationOption[];
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [queryState, setQueryState] = useState({ sourceValue: value, text: value });
  const query = queryState.sourceValue === value ? queryState.text : value;
  const [activeIndex, setActiveIndex] = useState(0);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [position, setPosition] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
      if (!value) setQueryState({ sourceValue: value, text: "" });
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    function updatePosition() {
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const gap = 6;
      const margin = 12;
      const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;
      const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(140, Math.min(288, openUp ? spaceAbove : spaceBelow));
      setPosition(
        openUp
          ? {
              left: rect.left,
              width: rect.width,
              bottom: window.innerHeight - rect.top + gap,
              maxHeight,
            }
          : {
              left: rect.left,
              width: rect.width,
              top: rect.bottom + gap,
              maxHeight,
            },
      );
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
  const normalizedValue = value.trim().toLocaleLowerCase("id-ID");
  const filtered = useMemo(() => {
    if (!normalizedQuery || normalizedQuery === normalizedValue) return options;
    return options.filter((item) =>
      item.name.toLocaleLowerCase("id-ID").includes(normalizedQuery),
    );
  }, [options, normalizedQuery, normalizedValue]);

  useEffect(() => {
    if (!open) return;
    const active = panelRef.current?.querySelector<HTMLElement>(
      '[data-active="true"]',
    );
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function select(option: LocationOption) {
    setQueryState({ sourceValue: option.name, text: option.name });
    onChange(option.name);
    setOpen(false);
  }

  function handleInputChange(text: string) {
    setQueryState({ sourceValue: "", text });
    setOpen(true);
    setActiveIndex(0);
    const lower = text.trim().toLocaleLowerCase("id-ID");
    if (lower === "") {
      onChange("");
    } else if (value && lower !== normalizedValue) {
      onChange("");
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      if (open && filtered[activeIndex]) {
        event.preventDefault();
        select(filtered[activeIndex]);
      }
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(false);
        setQueryState({ sourceValue: value, text: value });
      }
    }
  }

  const panel =
    open && !disabled && mounted && position
      ? createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              left: position.left,
              width: position.width,
              top: position.top,
              bottom: position.bottom,
              maxHeight: position.maxHeight,
            }}
            className="z-50 flex flex-col overflow-hidden rounded-xl border border-line bg-white p-1.5 shadow-[0_22px_50px_-18px_rgba(28,20,16,0.35)]"
          >
            {loading ? (
              <p className="px-2.5 py-3 text-[12px] font-medium text-[#6b5a50]">
                Memuat daftar...
              </p>
            ) : filtered.length === 0 ? (
              <p className="px-2.5 py-3 text-[12px] font-medium text-[#6b5a50]">
                Tidak ada hasil. Coba kata kunci lain.
              </p>
            ) : (
              <ul
                id={`${id}-listbox`}
                role="listbox"
                className="min-h-0 flex-1 overflow-y-auto"
              >
                {filtered.map((option, index) => {
                  const selected = option.name === value;
                  const active = index === activeIndex;
                  return (
                    <li
                      key={option.id}
                      role="option"
                      aria-selected={selected}
                      data-active={active}
                    >
                      <button
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => select(option)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium transition ${
                          active
                            ? "bg-brand-tint text-brand-deep"
                            : "text-ink"
                        } ${selected ? "font-bold" : ""}`}
                      >
                        <span className="truncate">{option.name}</span>
                        {selected ? (
                          <Check size={14} className="shrink-0 text-brand" />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={wrapRef} className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-autocomplete="list"
        value={query}
        onChange={(event) => handleInputChange(event.target.value)}
        onFocus={() => {
          if (!disabled) {
            setOpen(true);
            setActiveIndex(0);
          }
        }}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        className={inputClass}
      />
      <ChevronDown
        size={15}
        className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#9b897d] transition-transform ${
          open ? "rotate-180" : ""
        }`}
      />
      {panel}
    </div>
  );
}

export function LocationPicker({
  country,
  province,
  city,
  onCountryChange,
  onProvinceChange,
  onCityChange,
  disabled = false,
}: {
  country: string;
  province: string;
  city: string;
  onCountryChange: (value: string) => void;
  onProvinceChange: (value: string) => void;
  onCityChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [provinces, setProvinces] = useState<LocationOption[]>(() => readCache("provinces"));
  const [citiesState, setCitiesState] = useState<{ provinceId: string; options: LocationOption[] }>({ provinceId: "", options: [] });
  const [provinceLoadState, setProvinceLoadState] = useState<{ loading: boolean; error: string }>(() => ({
    loading: readCache("provinces").length === 0,
    error: "",
  }));
  const [cityLoadState, setCityLoadState] = useState<{ provinceId: string; loading: boolean; error: string }>({ provinceId: "", loading: false, error: "" });
  const hadCachedProvinces = useRef(provinces.length > 0);
  const loadingProvinces = provinceLoadState.loading;

  useEffect(() => {
    let active = true;
    fetch(API_BASE)
      .then((response) => {
        if (!response.ok) throw new Error("Daftar provinsi tidak tersedia.");
        return response.json();
      })
      .then((data: unknown) => {
        const options = parseOptions(data);
        if (!options.length) throw new Error("Daftar provinsi belum dapat dibaca.");
        writeCache("provinces", options);
        if (active) {
          setProvinces(options);
          setProvinceLoadState({ loading: false, error: "" });
        }
      })
      .catch(() => {
        if (active && !hadCachedProvinces.current) setProvinceLoadState({ loading: false, error: "Daftar lokasi belum tersedia. Periksa koneksi internet lalu coba lagi." });
      })
      .finally(() => {
        if (active) setProvinceLoadState((state) => ({ ...state, loading: false }));
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedProvince = useMemo(
    () => provinces.find((item) => item.name === province),
    [provinces, province],
  );
  const error = provinceLoadState.error || (selectedProvince && cityLoadState.provinceId === selectedProvince.id ? cityLoadState.error : "");
  const cachedCities = selectedProvince ? readCache(`regencies:${selectedProvince.id}`) : [];
  const cities = selectedProvince
    ? citiesState.provinceId === selectedProvince.id ? citiesState.options : cachedCities
    : [];
  const loadingCities = Boolean(selectedProvince && (cityLoadState.provinceId !== selectedProvince.id || cityLoadState.loading));

  useEffect(() => {
    let active = true;
    if (!selectedProvince) {
      return () => {
        active = false;
      };
    }
    const cacheKey = `regencies:${selectedProvince.id}`;
    const cached = readCache(cacheKey);
    fetch(`${API_BASE}?province=${encodeURIComponent(selectedProvince.id)}`)
      .then((response) => {
        if (!response.ok) throw new Error("Daftar kabupaten/kota tidak tersedia.");
        return response.json();
      })
      .then((data: unknown) => {
        const options = parseOptions(data);
        if (!options.length) throw new Error("Daftar kabupaten/kota belum dapat dibaca.");
        writeCache(cacheKey, options);
        if (active) {
          setCitiesState({ provinceId: selectedProvince.id, options });
          setCityLoadState({ provinceId: selectedProvince.id, loading: false, error: "" });
        }
      })
      .catch(() => {
        if (active && !cached.length) setCityLoadState({ provinceId: selectedProvince.id, loading: false, error: "Daftar kota belum tersedia. Periksa koneksi lalu pilih provinsi kembali." });
      })
      .finally(() => {
        if (active) setCityLoadState((state) => state.provinceId === selectedProvince.id
          ? { ...state, loading: false }
          : { provinceId: selectedProvince.id, loading: false, error: "" });
      });
    return () => {
      active = false;
    };
  }, [selectedProvince]);

  const selectClass = "mt-1 h-10 w-full rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block">
        <span className="text-[12px] font-bold text-[#6b5a50]">Negara</span>
        <select
          value={country || "Indonesia"}
          onChange={(event) => onCountryChange(event.target.value)}
          disabled={disabled}
          className={selectClass}
        >
          <option value="Indonesia">Indonesia</option>
        </select>
      </label>
      <div className="block">
        <span className="text-[12px] font-bold text-[#6b5a50]">Provinsi</span>
        <Combobox
          id="racik-province"
          value={province}
          options={provinces}
          onChange={onProvinceChange}
          disabled={disabled || loadingProvinces || provinces.length === 0}
          loading={loadingProvinces}
          placeholder={loadingProvinces ? "Memuat provinsi…" : "Pilih atau ketik provinsi"}
        />
      </div>
      <div className="block">
        <span className="text-[12px] font-bold text-[#6b5a50]">Kabupaten / Kota</span>
        <Combobox
          id="racik-city"
          value={city}
          options={cities}
          onChange={onCityChange}
          disabled={
            disabled ||
            !selectedProvince ||
            loadingCities ||
            cities.length === 0
          }
          loading={loadingCities}
          placeholder={
            loadingCities
              ? "Memuat kota…"
              : !selectedProvince
                ? "Pilih provinsi dulu"
                : "Pilih atau ketik kabupaten/kota"
          }
        />
      </div>
      {error ? <p className="text-[12px] font-medium text-amber-800 sm:col-span-3">{error}</p> : null}
    </div>
  );
}
