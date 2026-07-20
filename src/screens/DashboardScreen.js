// src/screens/DashboardScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, RefreshControl
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { collection, getDocs } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

const KATEGORI_WARNA = {
  'Rokok': '#16a34a',
  'Makanan': '#1a56db',
  'Minuman': '#f59e0b',
  'Lainnya': '#dc2626',
};

export default function DashboardScreen({ navigation }) {
  const [produk, setProduk]       = useState([]);
  const [transaksi, setTransaksi] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function loadData() {
    try {
      const [produkSnap, trxSnap] = await Promise.all([
        getDocs(collection(db, 'produk')),
        getDocs(collection(db, 'transaksi')),
      ]);
      setProduk(produkSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      setTransaksi(trxSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error('Gagal load dashboard:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => loadData());
    return unsub;
  }, [navigation]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  function fmt(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  function isHariIni(timestamp) {
    if (!timestamp) return false;
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return d.toDateString() === new Date().toDateString();
  }

  // --- Hitung data ---
  const stokKritis = produk.filter(p => p.stock <= p.stock_minimum);

  const trxHariIni = transaksi.filter(t => isHariIni(t.tanggal));
  const omzetHariIni = trxHariIni.reduce((s, t) => s + (t.total_harga || 0), 0);

  // Penjualan per kategori (bulan ini, dari semua transaksi)
  function getPenjualanKategori() {
    const map = {};
    const now = new Date();
    transaksi.forEach(t => {
      const tgl = t.tanggal?.toDate ? t.tanggal.toDate() : new Date(t.tanggal);
      if (tgl.getMonth() !== now.getMonth() || tgl.getFullYear() !== now.getFullYear()) return;
      (t.items || []).forEach(item => {
        const produkData = produk.find(p => p.nama_produk === item.nama_produk);
        const kat = produkData?.kategori || 'Lainnya';
        map[kat] = (map[kat] || 0) + item.subtotal;
      });
    });
    const arr = Object.entries(map).map(([nama, total]) => ({ nama, total }));
    const max = Math.max(...arr.map(a => a.total), 1);
    return arr.sort((a, b) => b.total - a.total).map(a => ({ ...a, pct: Math.round((a.total / max) * 100) }));
  }

  // Produk terlaris (top 5, semua waktu)
  function getProdukTerlaris() {
    const map = {};
    transaksi.forEach(t => {
      (t.items || []).forEach(item => {
        if (!map[item.nama_produk]) {
          const produkData = produk.find(p => p.nama_produk === item.nama_produk);
          map[item.nama_produk] = {
            nama: item.nama_produk,
            kategori: produkData?.kategori || '-',
            jumlah: 0,
            pendapatan: 0,
          };
        }
        map[item.nama_produk].jumlah += item.jumlah;
        map[item.nama_produk].pendapatan += item.subtotal;
      });
    });
    return Object.values(map).sort((a, b) => b.jumlah - a.jumlah).slice(0, 5);
  }

  const penjualanKategori = getPenjualanKategori();
  const terlaris = getProdukTerlaris();

  function rankColor(i) {
    return ['#f59e0b', '#94a3b8', '#cd7c3a', '#6b7280', '#6b7280'][i] || '#6b7280';
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#1a56db" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Dashboard</Text>
            <Text style={styles.headerSubtitle}>{auth.currentUser?.email}</Text>
          </View>
        </View>

        {/* STAT CARDS */}
        <View style={styles.statRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Omzet Hari Ini</Text>
            <Text style={styles.statValue}>{fmt(omzetHariIni)}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Transaksi</Text>
            <Text style={styles.statValue}>{trxHariIni.length}</Text>
          </View>
        </View>
        <View style={[styles.statCard, stokKritis.length > 0 && styles.statCardWarning, { marginBottom: 16 }]}>
          <Text style={styles.statLabel}>Stok Kritis</Text>
          <Text style={[styles.statValue, stokKritis.length > 0 && styles.statValueWarning]}>
            {stokKritis.length}
          </Text>
        </View>

        {/* ALERT STOK KRITIS */}
        {stokKritis.length > 0 && (
          <TouchableOpacity
            style={styles.alertBox}
            onPress={() => navigation.navigate('Barang', { screen: 'BarangList', params: { kritis: true } })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>⚠ Stok kritis – segera isi ulang</Text>
              <Text style={styles.alertItems}>
                {stokKritis.map(p => `${p.nama_produk} (stok: ${p.stock})`).join(', ')}
              </Text>
            </View>
            <Text style={styles.alertArrow}>→</Text>
          </TouchableOpacity>
        )}

        {/* PENJUALAN PER KATEGORI */}
        <Text style={styles.sectionTitle}>Penjualan per Kategori <Text style={styles.sectionNote}>(bulan ini)</Text></Text>
        <View style={styles.card}>
          {penjualanKategori.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada data penjualan bulan ini</Text>
          ) : (
            penjualanKategori.map((k, i) => (
              <View key={i} style={styles.kategoriRow}>
                <Text style={styles.kategoriLabel}>{k.nama}</Text>
                <View style={styles.progressBg}>
                  <View style={[styles.progressFg, { width: `${k.pct}%`, backgroundColor: KATEGORI_WARNA[k.nama] || '#6b7280' }]} />
                </View>
                <Text style={styles.kategoriPct}>{k.pct}%</Text>
              </View>
            ))
          )}
        </View>

        {/* PRODUK TERLARIS */}
        <Text style={styles.sectionTitle}>Produk Terlaris</Text>
        <View style={styles.card}>
          {terlaris.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada data transaksi</Text>
          ) : (
            terlaris.map((p, i) => (
              <View key={i} style={styles.terlarisRow}>
                <View style={[styles.rankBadge, { backgroundColor: rankColor(i) + '20' }]}>
                  <Text style={[styles.rankText, { color: rankColor(i) }]}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.terlarisNama}>{p.nama}</Text>
                  <Text style={styles.terlarisKategori}>{p.kategori}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.terlarisJumlah}>{p.jumlah} pcs</Text>
                  <Text style={styles.terlarisPendapatan}>{fmt(p.pendapatan)}</Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* TRANSAKSI HARI INI */}
        <Text style={styles.sectionTitle}>Transaksi Hari Ini</Text>
        <View style={styles.card}>
          {trxHariIni.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada transaksi hari ini</Text>
          ) : (
            trxHariIni
              .sort((a, b) => (b.tanggal?.toMillis?.() || 0) - (a.tanggal?.toMillis?.() || 0))
              .map((t, i) => (
                <View key={i} style={styles.trxRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.trxNo}>{t.no_data}</Text>
                    <Text style={styles.trxKasir}>{t.kasir}</Text>
                  </View>
                  <Text style={styles.trxTotal}>{fmt(t.total_harga)}</Text>
                </View>
              ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#1a1a2e' },
  headerSubtitle: { fontSize: 12, color: '#8a8fa8' },
  logoutText: { color: '#dc2626', fontWeight: '600', fontSize: 14 },

  statRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: '#fff', borderRadius: 10, padding: 14, borderWidth: 1, borderColor: '#e8eaf0' },
  statCardWarning: { backgroundColor: '#fffbeb', borderColor: '#fcd34d' },
  statLabel: { fontSize: 10, color: '#8a8fa8', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 },
  statValue: { fontSize: 18, fontWeight: '700', color: '#1a1a2e' },
  statValueWarning: { color: '#dc2626' },

  alertBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d',
    borderRadius: 8, padding: 12, marginBottom: 16,
  },
  alertTitle: { fontSize: 12, fontWeight: '700', color: '#92400e' },
  alertItems: { fontSize: 11, color: '#b45309', marginTop: 4 },
  alertArrow: { fontSize: 16, color: '#b45309', marginLeft: 8 },

  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#1a1a2e', marginBottom: 8, marginTop: 4 },
  sectionNote: { fontSize: 11, color: '#8a8fa8', fontWeight: '400' },

  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#e8eaf0', marginBottom: 16 },
  emptyText: { fontSize: 12, color: '#8a8fa8', textAlign: 'center', paddingVertical: 8 },

  kategoriRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  kategoriLabel: { fontSize: 12, color: '#4a5068', width: 70 },
  progressBg: { flex: 1, height: 10, backgroundColor: '#e8eaf0', borderRadius: 99, marginHorizontal: 8 },
  progressFg: { height: '100%', borderRadius: 99 },
  kategoriPct: { fontSize: 11, color: '#4a5068', width: 36, textAlign: 'right' },

  terlarisRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f0f2f8' },
  rankBadge: { width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  rankText: { fontSize: 12, fontWeight: '700' },
  terlarisNama: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
  terlarisKategori: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  terlarisJumlah: { fontSize: 12, fontWeight: '700', color: '#1a56db' },
  terlarisPendapatan: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },

  trxRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f0f2f8' },
  trxNo: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
  trxKasir: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  trxTotal: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
});