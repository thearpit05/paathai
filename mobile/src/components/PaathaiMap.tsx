import React, { useMemo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';

export interface MapMarkerItem {
  id: string;
  latitude: number;
  longitude: number;
  title?: string;
  description?: string;
  color?: string;
}

interface PaathaiMapProps {
  center: { latitude: number; longitude: number };
  zoom?: number;
  markers?: MapMarkerItem[];
  polyline?: [number, number][];
  polylineColor?: string;
  style?: ViewStyle;
}

/**
 * Zero-API-key OpenStreetMap renderer for standalone Android APKs.
 * Uses Leaflet + OSM tiles inside an isolated map viewport while keeping
 * all app screens, forms, and navigation 100% native React Native.
 */
export function PaathaiMap({
  center,
  zoom = 13,
  markers = [],
  polyline = [],
  polylineColor = '#1EA363',
  style,
}: PaathaiMapProps) {
  const html = useMemo(() => {
    const safeData = JSON.stringify({
      center,
      zoom,
      markers,
      polyline,
      polylineColor,
    });

    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E4F3E9; }
    .leaflet-control-attribution { font-size: 9px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function() {
      var cfg = ${safeData};
      var map = L.map('map', { zoomControl: true }).setView([cfg.center.latitude, cfg.center.longitude], cfg.zoom);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      var bounds = [];
      if (Array.isArray(cfg.polyline) && cfg.polyline.length > 1) {
        var line = L.polyline(cfg.polyline, { color: cfg.polylineColor || '#1EA363', weight: 5, opacity: 0.9 }).addTo(map);
        bounds = bounds.concat(cfg.polyline);
      }
      if (Array.isArray(cfg.markers)) {
        cfg.markers.forEach(function(m) {
          var marker = L.circleMarker([m.latitude, m.longitude], {
            radius: 8,
            color: '#ffffff',
            weight: 2,
            fillColor: m.color || '#1EA363',
            fillOpacity: 1
          }).addTo(map);
          if (m.title || m.description) {
            marker.bindPopup('<b>' + (m.title || '') + '</b><br/>' + (m.description || ''));
          }
          bounds.push([m.latitude, m.longitude]);
        });
      }
      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [24, 24] });
      }
    })();
  </script>
</body>
</html>`;
  }, [center, zoom, markers, polyline, polylineColor]);

  return (
    <View style={[styles.container, style]}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden', backgroundColor: '#E4F3E9' },
  webview: { flex: 1, backgroundColor: 'transparent' },
});
