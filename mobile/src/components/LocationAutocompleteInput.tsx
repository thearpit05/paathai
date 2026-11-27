import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Briefcase,
  Bus,
  GraduationCap,
  Home,
  Hospital,
  MapPin,
  Plane,
  Star,
  Train,
  Utensils,
  X,
} from 'lucide-react-native';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { GeocodedPlace } from '@/types/api';

function PlaceIcon({ type }: { type?: string | null }) {
  const t = (type || 'general').toLowerCase();
  const c = colors.primaryGreen;
  if (t === 'home') return <Home size={18} color={c} />;
  if (t === 'work') return <Briefcase size={18} color={c} />;
  if (t === 'college') return <GraduationCap size={18} color={c} />;
  if (t === 'airport') return <Plane size={18} color={c} />;
  if (t === 'railway_station') return <Train size={18} color={c} />;
  if (t === 'bus_station') return <Bus size={18} color={c} />;
  if (t === 'hospital') return <Hospital size={18} color={colors.danger} />;
  if (t === 'restaurant') return <Utensils size={18} color={colors.warning} />;
  return <MapPin size={18} color={c} />;
}

interface LocationAutocompleteInputProps {
  label: string;
  value: string;
  placeholder: string;
  userCoords?: { latitude: number; longitude: number } | null;
  onChangeText: (text: string) => void;
  onSelectPlace: (place: GeocodedPlace) => void;
  onSaveFavourite?: (place: GeocodedPlace) => void;
}

export function LocationAutocompleteInput({
  label,
  value,
  placeholder,
  userCoords,
  onChangeText,
  onSelectPlace,
  onSaveFavourite,
}: LocationAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<GeocodedPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = value.trim();
    if (!open || trimmed.length < 1) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const seq = ++requestSeq.current;
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await paathaiApi.autocompleteLocations(
          {
            q: trimmed,
            lat: userCoords?.latitude,
            lon: userCoords?.longitude,
            lang: 'en',
          },
          controller.signal
        );
        // Protect against stale responses overwriting newer queries
        if (seq !== requestSeq.current) return;
        setSuggestions(res.suggestions || []);
        if ((res.suggestions || []).length === 0) {
          setErrorMsg('No matching places found. Try another keyword or tap on the map below.');
        } else if (res.provider_warning) {
          setErrorMsg(res.provider_warning);
        }
      } catch (err: unknown) {
        if (seq !== requestSeq.current) return;
        if (err instanceof Error && err.message === 'Request cancelled') return;
        setSuggestions([]);
        setErrorMsg(err instanceof Error ? err.message : 'Location search unavailable');
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [value, open, userCoords?.latitude, userCoords?.longitude]);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={(txt) => {
            onChangeText(txt);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          placeholderTextColor={colors.secondaryText}
          style={styles.input}
        />
        {loading ? <ActivityIndicator size="small" color={colors.primaryGreen} style={{ marginRight: 6 }} /> : null}
        {value.length > 0 ? (
          <Pressable
            onPress={() => {
              onChangeText('');
              setSuggestions([]);
              setErrorMsg(null);
              setOpen(false);
            }}
            accessibilityLabel={`Clear ${label}`}
            style={styles.clearBtn}
          >
            <X size={16} color={colors.secondaryText} />
          </Pressable>
        ) : null}
      </View>

      {open && errorMsg ? <Text style={styles.helperError}>{errorMsg}</Text> : null}

      {open && suggestions.length > 0 ? (
        <View style={styles.dropdown}>
          {suggestions.map((item, idx) => (
            <View key={`${item.latitude}-${item.longitude}-${idx}`} style={styles.itemRow}>
              <Pressable
                style={styles.itemMain}
                onPress={() => {
                  setOpen(false);
                  setSuggestions([]);
                  setErrorMsg(null);
                  onSelectPlace(item);
                  paathaiApi
                    .recordRecentSearch({
                      query_text: value.trim() || item.display_name,
                      display_name: item.display_name,
                      locality: item.locality,
                      city: item.city,
                      place_type: item.place_type,
                      latitude: item.latitude,
                      longitude: item.longitude,
                    })
                    .catch(() => {});
                }}
              >
                <PlaceIcon type={item.place_type} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {item.display_name}
                  </Text>
                  <Text style={styles.itemMeta} numberOfLines={1}>
                    {[item.locality, item.city, item.distance_km !== null && item.distance_km !== undefined ? `${item.distance_km} km away` : null, item.source]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                </View>
              </Pressable>
              {onSaveFavourite && item.source !== 'favourite' ? (
                <Pressable onPress={() => onSaveFavourite(item)} style={styles.starBtn}>
                  <Star size={16} color={colors.warning} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: spacing.sm },
  label: { ...typography.caption, color: colors.primaryText, fontWeight: '600', marginBottom: 4 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  input: { flex: 1, fontSize: 14, color: colors.primaryText, paddingVertical: 10 },
  clearBtn: { padding: 6 },
  helperError: { ...typography.caption, color: colors.warning, marginTop: 4 },
  dropdown: {
    marginTop: 6,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  itemTitle: { fontSize: 13, fontWeight: '600', color: colors.primaryText },
  itemMeta: { fontSize: 11, color: colors.secondaryText, marginTop: 1 },
  starBtn: { padding: 12 },
});
