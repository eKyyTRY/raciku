"use client";

import { useEffect, useMemo, useState } from "react";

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
  const [provinces, setProvinces] = useState<LocationOption[]>([]);
  const [cities, setCities] = useState<LocationOption[]>([]);
  const [loadingProvinces, setLoadingProvinces] = useState(true);
  const [loadingCities, setLoadingCities] = useState(false);
  const [error, setError] = useState("");
  const [provinceQuery, setProvinceQuery] = useState(province);
  const [cityQuery, setCityQuery] = useState(city);

  useEffect(() => {
    let active = true;
    const cached = readCache("provinces");
    if (cached.length) {
      setProvinces(cached);
      setLoadingProvinces(false);
    }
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
          setError("");
        }
      })
      .catch(() => {
        if (active && !cached.length) setError("Daftar lokasi belum tersedia. Periksa koneksi internet lalu coba lagi.");
      })
      .finally(() => {
        if (active) setLoadingProvinces(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedProvince = useMemo(
    () => provinces.find((item) => item.name === province),
    [provinces, province],
  );

  useEffect(() => {
    if (province) setProvinceQuery(province);
  }, [province]);

  useEffect(() => {
    if (city) setCityQuery(city);
  }, [city]);

  function updateProvinceQuery(value: string) {
    setProvinceQuery(value);
    setCityQuery("");
    const match = provinces.find((item) => item.name.toLocaleLowerCase("id-ID") === value.trim().toLocaleLowerCase("id-ID"));
    onProvinceChange(match?.name ?? "");
  }

  function updateCityQuery(value: string) {
    setCityQuery(value);
    const match = cities.find((item) => item.name.toLocaleLowerCase("id-ID") === value.trim().toLocaleLowerCase("id-ID"));
    onCityChange(match?.name ?? "");
  }

  useEffect(() => {
    let active = true;
    setError("");
    if (!selectedProvince) {
      setCities([]);
      setLoadingCities(false);
      return () => {
        active = false;
      };
    }
    const cacheKey = `regencies:${selectedProvince.id}`;
    const cached = readCache(cacheKey);
    if (cached.length) {
      setCities(cached);
      setLoadingCities(false);
    } else {
      setCities([]);
      setLoadingCities(true);
    }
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
          setCities(options);
          setError("");
        }
      })
      .catch(() => {
        if (active && !cached.length) setError("Daftar kota belum tersedia. Periksa koneksi lalu pilih provinsi kembali.");
      })
      .finally(() => {
        if (active) setLoadingCities(false);
      });
    return () => {
      active = false;
    };
  }, [selectedProvince]);

  const selectClass = "mt-1 h-11 w-full rounded-lg border border-[#d9c8bc] bg-white px-3 text-[12.5px] font-medium text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block">
        <span className="text-[11px] font-bold text-[#6b5a50]">Negara</span>
        <select
          value={country || "Indonesia"}
          onChange={(event) => onCountryChange(event.target.value)}
          disabled={disabled}
          className={selectClass}
        >
          <option value="Indonesia">Indonesia</option>
        </select>
      </label>
      <label className="block">
        <span className="text-[11px] font-bold text-[#6b5a50]">Provinsi</span>
        <input
          aria-autocomplete="list"
          aria-controls="racik-province-options"
          list="racik-province-options"
          value={provinceQuery}
          onChange={(event) => updateProvinceQuery(event.target.value)}
          disabled={disabled || loadingProvinces || provinces.length === 0}
          placeholder={loadingProvinces ? "Memuat provinsi…" : "Ketik nama provinsi"}
          autoComplete="off"
          className={selectClass}
        />
        <datalist id="racik-province-options">
          {provinces.map((item) => <option key={item.id} value={item.name} />)}
        </datalist>
      </label>
      <label className="block">
        <span className="text-[11px] font-bold text-[#6b5a50]">Kabupaten / Kota</span>
        <input
          aria-autocomplete="list"
          aria-controls="racik-city-options"
          list="racik-city-options"
          value={cityQuery}
          onChange={(event) => updateCityQuery(event.target.value)}
          disabled={disabled || !selectedProvince || loadingCities || cities.length === 0}
          placeholder={loadingCities ? "Memuat kota…" : "Ketik kabupaten/kota"}
          autoComplete="off"
          className={selectClass}
        />
        <datalist id="racik-city-options">
          {cities.map((item) => <option key={item.id} value={item.name} />)}
        </datalist>
      </label>
      {error ? <p className="text-[10px] font-medium text-amber-800 sm:col-span-3">{error}</p> : null}
    </div>
  );
}
