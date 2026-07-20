import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  ActivityIndicator, RefreshControl, Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { collection, getDocs } from 'firebase/firestore';
import { LineChart } from 'react-native-chart-kit';
import { db } from '../config/firebase';

const screenWidth = Dimensions.get('window').width;

export default function LaporanScreen() {
  const [transaksi, setTransaksi] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function loadData() {
    try {
      const snapshot = await getDocs(collection(db, 'transaksi'));
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTransaksi(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  function fmt(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  // Hitung data 7 hari terakhir
  function getPendapatanHarian() {
    const today = new Date();
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      days.push(d);
    }

    const labels = days.map(d => d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }));
    const values = days.map(day => {
      const dayStr = day.toDateString();
      return transaksi
        .filter(t => {
          const tglTrx = t.tanggal?.toDate ? t.tanggal.toDate() : new Date(t.tanggal);
          return tglTrx.toDateString() === dayStr;
        })
        .reduce((sum, t) => sum + (t.total_harga || 0), 0);
    });

    return { labels, values };
  }

  // Hitung produk terlaris
  function getProdukTerlaris() {
    const map = {};
    transaksi.forEach(t => {
      (t.items || []).forEach(item => {
        if (!map[item.nama_produk]) {
          map[item.nama_produk] = { nama: item.nama_produk, jumlah: 0, pendapatan: 0 };
        }
        map[item.nama_produk].jumlah += item.jumlah;
        map[item.nama_produk].pendapatan += item.subtotal;
      });
    });
    return Object.values(map)
      .sort((a, b) => b.jumlah - a.jumlah)
      .slice(0, 5);
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#1a56db" />
      </SafeAreaView>
    );
  }

  const totalPendapatan = transaksi.reduce((s, t) => s + (t.total_harga || 0), 0);
  const totalTransaksi  = transaksi.length;
  const { labels, values } = getPendapatanHarian();
  const terlaris = getProdukTerlaris();

  const chartData = {
    labels,
    datasets: [{ data: values.length ? values : [0] }],
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      >
        <Text style={styles.title}>Laporan</Text>
        <Text style={styles.subtitle}>7 hari terakhir</Text>

        <View style={styles.statRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Transaksi</Text>
            <Text style={styles.statValue}>{totalTransaksi}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Pendapatan</Text>
            <Text style={styles.statValuePendapatan}>{fmt(totalPendapatan)}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Pendapatan Harian</Text>
        <View style={styles.chartCard}>
          <LineChart
            data={chartData}
            width={screenWidth - 64}
            height={200}
            yAxisLabel="Rp"
            yAxisInterval={1}
            chartConfig={{
              backgroundColor: '#fff',
              backgroundGradientFrom: '#fff',
              backgroundGradientTo: '#fff',
              decimalPlaces: 0,
              color: (opacity = 1) => `rgba(26, 86, 219, ${opacity})`,
              labelColor: (opacity = 1) => `rgba(138, 143, 168, ${opacity})`,
              style: { borderRadius: 16 },
              propsForDots: { r: '4', strokeWidth: '2', stroke: '#1a56db' },
            }}
            bezier
            style={{ borderRadius: 16 }}
          />
        </View>

        <Text style={styles.sectionTitle}>Produk Terlaris</Text>
        {terlaris.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada data transaksi</Text>
        ) : (
          terlaris.map((p, i) => (
            <View key={i} style={styles.produkCard}>
              <View style={[styles.rankBadge, { backgroundColor: rankColor(i) + '20' }]}>
                <Text style={[styles.rankText, { color: rankColor(i) }]}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.produkNama}>{p.nama}</Text>
                <Text style={styles.produkSub}>{p.jumlah} pcs terjual</Text>
              </View>
              <Text style={styles.produkPendapatan}>{fmt(p.pendapatan)}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function rankColor(i) {
  const colors = ['#f59e0b', '#94a3b8', '#cd7c3a', '#6b7280', '#6b7280'];
  return colors[i] || '#6b7280';
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  title: { fontSize: 22, fontWeight: '700', color: '#1a1a2e' },
  subtitle: { fontSize: 12, color: '#8a8fa8', marginTop: 2, marginBottom: 16 },
  statRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  statCard: { flex: 1, backgroundColor: '#fff', borderRadius: 10, padding: 16, borderWidth: 1, borderColor: '#e8eaf0' },
  statLabel: { fontSize: 11, color: '#8a8fa8', marginBottom: 4, textTransform: 'uppercase' },
  statValue: { fontSize: 22, fontWeight: '700', color: '#7c3aed' },
  statValuePendapatan: { fontSize: 16, fontWeight: '700', color: '#1a56db' },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10, color: '#1a1a2e' },
  chartCard: { backgroundColor: '#fff', borderRadius: 16, padding: 8, marginBottom: 20, alignItems: 'center' },
  emptyText: { textAlign: 'center', color: '#8a8fa8', marginTop: 20 },
  produkCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#e8eaf0'
  },
  rankBadge: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  rankText: { fontWeight: '700', fontSize: 12 },
  produkNama: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
  produkSub: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  produkPendapatan: { fontSize: 13, fontWeight: '700', color: '#1a56db' },
});