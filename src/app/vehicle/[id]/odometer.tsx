import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { addOdometerReading, getEstimatedKm, getLastReading, type OdometerReading } from '@/db/vehicles';
import { readOdometerFromPhoto, type OdometerCandidate } from '@/ocr/odometer-ocr';
import { checkAndNotify } from '@/reminders/reminders';
import { Button, Card, colors, formatKm, s } from '@/ui/kit';

export default function OdometerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicleId = Number(id);

  const [last, setLast] = useState<OdometerReading | null>(null);
  const [estimated, setEstimated] = useState<number | null>(null);
  const [kmText, setKmText] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<OdometerCandidate[]>([]);
  const [ocrValue, setOcrValue] = useState<string | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getLastReading(vehicleId).then(setLast);
    getEstimatedKm(vehicleId).then(setEstimated);
  }, [vehicleId]);

  const km = parseInt(kmText.replace(/\D/g, ''), 10);
  const kmValid = Number.isFinite(km) && km > 0 && km < 10_000_000;

  async function takePhoto(fromGallery: boolean) {
    setOcrError(null);
    if (!fromGallery) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Câmera', 'Permita o acesso à câmera para fotografar o odômetro.');
        return;
      }
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.9,
      // O recorte ajuda muito o OCR: deixe só os números do odômetro na imagem.
      allowsEditing: true,
    };
    const res = fromGallery
      ? await ImagePicker.launchImageLibraryAsync(opts)
      : await ImagePicker.launchCameraAsync(opts);
    if (res.canceled || !res.assets[0]) return;

    const uri = res.assets[0].uri;
    setPhotoUri(uri);
    setCandidates([]);
    setOcrBusy(true);
    try {
      const found = await readOdometerFromPhoto(uri, last?.km ?? null);
      setCandidates(found);
      if (found[0]) {
        setKmText(String(found[0].km));
        setOcrValue(String(found[0].km));
      } else {
        setOcrError('Não encontrei números na foto. Tente aproximar e recortar só o visor, ou digite abaixo.');
      }
    } catch (e) {
      setOcrError(e instanceof Error ? e.message : String(e));
    } finally {
      setOcrBusy(false);
    }
  }

  async function save() {
    if (!kmValid) return;
    if (last && km < last.km) {
      const ok = await confirm(
        'Valor menor que o anterior',
        `A última leitura foi ${formatKm(last.km)}. Salvar ${formatKm(km)} mesmo assim?`,
      );
      if (!ok) return;
    }
    setSaving(true);
    try {
      // "photo" só se o valor salvo for exatamente o lido pelo OCR (sem correção manual).
      const source = ocrValue !== null && String(km) === ocrValue ? 'photo' : 'manual';
      await addOdometerReading(vehicleId, km, source);
      await checkAndNotify(vehicleId).catch(() => {});
      router.back();
    } catch (e) {
      Alert.alert('Erro ao salvar', String(e));
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={s.screen}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {last ? (
          <Card>
            <Text style={s.subtitle}>Última leitura informada</Text>
            <Text style={[s.title, { marginTop: 4 }]}>{formatKm(last.km)}</Text>
            {estimated !== null && estimated !== last.km ? (
              <Text style={s.hint}>Estimativa atual com GPS: {formatKm(estimated)}</Text>
            ) : null}
          </Card>
        ) : null}

        <Card>
          <Text style={[s.label, { fontSize: 16 }]}>Foto do visor</Text>
          <Text style={[s.hint, { marginTop: 0 }]}>
            Fotografe o painel com o carro ligado e recorte só os números do odômetro (não o parcial/TRIP).
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 2 }}>
              <Button title="📷 Tirar foto" onPress={() => takePhoto(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Galeria" variant="secondary" onPress={() => takePhoto(true)} />
            </View>
          </View>

          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={{ width: '100%', height: 160, borderRadius: 8, marginTop: 12, backgroundColor: '#000' }}
              resizeMode="contain"
            />
          ) : null}
          {ocrBusy ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
              <ActivityIndicator />
              <Text style={s.subtitle}>Lendo os números…</Text>
            </View>
          ) : null}
          {ocrError ? <Text style={{ color: colors.warn, marginTop: 10 }}>{ocrError}</Text> : null}
          {candidates.length > 1 ? (
            <View style={{ marginTop: 12 }}>
              <Text style={s.hint}>Outros números encontrados. Toque para usar:</Text>
              <View style={[s.chips, { marginTop: 6 }]}>
                {candidates.map((c) => (
                  <Pressable
                    key={c.km}
                    style={[s.chip, String(c.km) === kmText && { borderColor: colors.primary, borderWidth: 2 }]}
                    onPress={() => {
                      setKmText(String(c.km));
                      setOcrValue(String(c.km));
                    }}>
                    <Text>{c.km.toLocaleString('pt-BR')}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </Card>

        <Card>
          <Text style={s.label}>Odômetro atual (km)</Text>
          <TextInput
            value={kmText}
            onChangeText={setKmText}
            keyboardType="number-pad"
            placeholder="Ex.: 45321"
            placeholderTextColor="#9AA4B2"
            style={[s.input, { fontSize: 28, fontWeight: '700', textAlign: 'center' }]}
            maxLength={9}
          />
          <Text style={s.hint}>
            {ocrValue
              ? 'Valor lido da foto. Confira e corrija se estiver diferente do painel.'
              : 'Digite o valor ou use a foto acima.'}
          </Text>
        </Card>

        <Button title="Salvar leitura" onPress={save} disabled={!kmValid} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function confirm(title: string, message: string) {
  return new Promise<boolean>((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Salvar', onPress: () => resolve(true) },
    ]),
  );
}
