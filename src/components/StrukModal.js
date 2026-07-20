// src/components/StrukModal.js
import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, FlatList, Alert } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';

export default function StrukModal({ visible, onClose, transaksi }) {
  const strukRef = useRef();

  async function handleShare() {
    try {
      const uri = await captureRef(strukRef, { format: 'png', quality: 1 });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(uri);
      } else {
        Alert.alert('Gagal', 'Fitur share tidak tersedia di device ini');
      }
    } catch (e) {
      Alert.alert('Gagal', 'Tidak bisa membuat struk: ' + e.message);
    }
  }

  if (!transaksi) return null;

  function fmt(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  function formatTanggal(timestamp) {
    if (!timestamp) return '-';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalWrap}>
          <View style={styles.struk} ref={strukRef} collapsable={false}>
            <View style={styles.header}>
              <Text style={styles.storeName}>WARGO</Text>
              <Text style={styles.storeSub}>Warung Digital</Text>
            </View>

            <View style={styles.dashed} />

            <View style={styles.row}>
              <Text style={styles.label}>No</Text>
              <Text style={styles.bold}>{transaksi.no_data}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Tanggal</Text>
              <Text style={styles.value}>{formatTanggal(transaksi.tanggal)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Kasir</Text>
              <Text style={styles.value}>{transaksi.kasir}</Text>
            </View>

            <View style={styles.dashed} />

            {(transaksi.items || []).map((item, i) => (
              <View key={i} style={{ marginBottom: 6 }}>
                <Text style={styles.itemNama}>{item.nama_produk}</Text>
                <View style={styles.row}>
                  <Text style={styles.itemSub}>{fmt(item.harga_satuan)} x {item.jumlah}</Text>
                  <Text style={styles.bold}>{fmt(item.subtotal)}</Text>
                </View>
              </View>
            ))}

            <View style={styles.dashed} />

            <View style={styles.row}>
              <Text style={styles.label}>Total</Text>
              <Text style={styles.total}>{fmt(transaksi.total_harga)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Tunai</Text>
              <Text style={styles.value}>{fmt(transaksi.uang_bayar)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Kembalian</Text>
              <Text style={styles.kembalian}>{fmt(transaksi.kembalian)}</Text>
            </View>

            <View style={styles.dashed} />

            <Text style={styles.footer}>Terima kasih telah berbelanja!</Text>
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity style={[styles.btnTutup, { flex: 1 }]} onPress={onClose}>
              <Text style={styles.btnTutupText}>Tutup</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btnPrint, { flex: 1 }]} onPress={handleShare}>
              <Text style={styles.btnPrintText}>🖨 Print/Share</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalWrap: { width: '85%', maxWidth: 340 },
  struk: {
    backgroundColor: '#fff', borderRadius: 16, padding: 20,
  },
  header: { alignItems: 'center', marginBottom: 8 },
  storeName: { fontSize: 18, fontWeight: '700', letterSpacing: 2, color: '#1a1a2e' },
  storeSub: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  dashed: { borderTopWidth: 1, borderColor: '#e0e0e0', borderStyle: 'dashed', marginVertical: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  label: { fontSize: 12, color: '#8a8fa8' },
  value: { fontSize: 12, color: '#1a1a2e' },
  bold: { fontSize: 12, fontWeight: '700', color: '#1a1a2e' },
  itemNama: { fontSize: 12, fontWeight: '600', color: '#1a1a2e' },
  itemSub: { fontSize: 11, color: '#8a8fa8' },
  total: { fontSize: 16, fontWeight: '700', color: '#1a56db' },
  kembalian: { fontSize: 13, fontWeight: '700', color: '#16a34a' },
  footer: { textAlign: 'center', fontSize: 11, color: '#8a8fa8', marginTop: 4 },
  buttonRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btnTutup: { backgroundColor: '#fff', paddingVertical: 12, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#e8eaf0' },
  btnTutupText: { color: '#4a5068', fontWeight: '700', fontSize: 13 },
  btnPrint: { backgroundColor: '#1a56db', paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  btnPrintText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});