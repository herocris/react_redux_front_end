import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import { divIcon, latLngBounds } from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap, ZoomControl } from 'react-leaflet';
import { Box, Button, Typography } from '@mui/material';
import { Link } from 'react-router';
import type { MapItem } from '../../map/types';

const markerIcon = divIcon({ className: '', html: '<span style="display:block;width:24px;height:24px;background:#1251a4;border:3px solid white;border-radius:50%;box-shadow:0 2px 5px #0006"></span>', iconSize: [24, 24] });
const MapBounds = ({ items }: { items: MapItem[] }) => {
    const map = useMap();
    useEffect(() => {
        if (items.length) map.fitBounds(latLngBounds(items.map(item => [item.latitud, item.longitud])), { padding: [25, 25], maxZoom: 11, animate: false });
    }, [items, map]);
    return null;
};

export default function DashboardMap({ items, canOpenDetail }: { items: MapItem[]; canOpenDetail: boolean }) {
    // Co-located records share a marker, keeping every record reachable.
    const groups = new Map<string, MapItem[]>();
    for (const item of items) {
        const key = `${item.latitud},${item.longitud}`;
        const group = groups.get(key) ?? []; group.push(item); groups.set(key, group);
    }
    return <Box role="region" aria-label="Ubicaciones de decomisos" sx={{ borderRadius: 2, overflow: 'hidden', '& .leaflet-container': { zIndex: 0 } }}>
        <MapContainer center={[14.265, -86.568]} zoom={7} zoomControl={false} scrollWheelZoom={false} style={{ height: 340, width: '100%' }}>
            <ZoomControl zoomInTitle="Acercar" zoomOutTitle="Alejar" />
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <MapBounds items={items} />
            {[...groups.entries()].map(([key, group]) => <Marker key={key} position={[group[0].latitud, group[0].longitud]} icon={markerIcon}
                title={`${group.length} decomiso(s) en esta ubicación`} alt={`${group.length} decomiso(s) en esta ubicación`}>
                <Popup><Box sx={{ maxHeight: 200, overflowY: 'auto' }}>
                    {group.map(item => <Box key={item.id} sx={{ mb: 1 }}><Typography variant="body2">Decomiso {item.id}</Typography>
                        <Typography variant="body2">{item.observacion}</Typography>
                        {canOpenDetail && <Button component={Link} to={`/confiscation/detail/${item.id}`} size="small">Ver decomiso {item.id}</Button>}
                    </Box>)}
                </Box></Popup>
            </Marker>)}
        </MapContainer>
    </Box>;
}
