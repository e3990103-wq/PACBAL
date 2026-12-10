import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Mail, Send, X } from 'lucide-react';
import {
  generateCentreId,
  getCentreBookmarkUrl,
  getSavedShareBaseUrl,
  isDevPreviewHost,
  saveShareBaseUrl,
} from '../utils/centerWorkspace';

export interface InviteCenterPrefill {
  centreId?: string;
  schoolName?: string;
  schoolEmail?: string;
}

interface ShareCenterModalProps {
  isOpen: boolean;
  prefill?: InviteCenterPrefill | null;
  isSending: boolean;
  onSendInvite: (params: {
    centreId: string;
    schoolName: string;
    schoolEmail: string;
    isExistingCenter: boolean;
    customBaseUrl: string;
  }) => Promise<{ centreId: string; centerUrl: string }>;
  onClose: () => void;
}

export const ShareCenterModal: React.FC<ShareCenterModalProps> = ({
  isOpen,
  prefill,
  isSending,
  onSendInvite,
  onClose,
}) => {
  const [schoolName, setSchoolName] = useState('');
  const [schoolEmail, setSchoolEmail] = useState('');
  const [baseUrl, setBaseUrl] = useState<string>(() => getSavedShareBaseUrl());
  const [pendingCentreId, setPendingCentreId] = useState<string>(() => generateCentreId());
  const [step, setStep] = useState<'form' | 'confirm' | 'sent'>('form');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentUrl, setSentUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSchoolName(prefill?.schoolName || '');
    setSchoolEmail(prefill?.schoolEmail || '');
    setBaseUrl(getSavedShareBaseUrl());
    setPendingCentreId(prefill?.centreId || generateCentreId());
    setStep('form');
    setErrorMsg(null);
    setSentUrl('');
    setCopied(false);
  }, [isOpen, prefill]);

  if (!isOpen) return null;

  const isExistingCenter = Boolean(prefill?.centreId);
  const cleanedBase = baseUrl.trim().replace(/\/+$/, '') || getSavedShareBaseUrl();
  const previewUrl = getCentreBookmarkUrl(pendingCentreId, cleanedBase);
  const showDevWarning = isDevPreviewHost();

  const handlePrepare = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = schoolName.trim();
    const trimmedEmail = schoolEmail.trim().toLowerCase();
    if (!trimmedName) {
      setErrorMsg('Escriu el nom del centre educatiu.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Escriu una adreça de correu electrònic vàlida.');
      return;
    }
    if (!/^https?:\/\/.+/.test(cleanedBase)) {
      setErrorMsg('La URL base pública ha de començar per https://');
      return;
    }
    saveShareBaseUrl(cleanedBase);
    setErrorMsg(null);
    setStep('confirm');
  };

  const handleConfirmSend = async () => {
    setErrorMsg(null);
    try {
      const savedBase = saveShareBaseUrl(cleanedBase);
      const result = await onSendInvite({
        centreId: pendingCentreId,
        schoolName: schoolName.trim(),
        schoolEmail: schoolEmail.trim().toLowerCase(),
        isExistingCenter,
        customBaseUrl: savedBase,
      });
      setSentUrl(result.centerUrl);
      setStep('sent');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No s’ha pogut enviar el correu.');
    }
  };

  const handleCopy = async (urlToCopy: string) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      const input = document.getElementById('sent-centre-url-input') as HTMLInputElement | null;
      if (input) {
        input.focus();
        input.select();
      }
    }
  };

  const handleInviteAnother = () => {
    setSchoolName('');
    setSchoolEmail('');
    setPendingCentreId(generateCentreId());
    setSentUrl('');
    setErrorMsg(null);
    setStep('form');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Compartir i enviar enllaç a un centre</h3>
            <p className="text-xs text-slate-600 mt-1">
              Introdueix les dades del centre per generar la seva còpia independent, enviar-li l’enllaç directament per
              correu i desar-lo a la teva pestanya de Centres.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tancar"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {showDevWarning && (
          <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Assegura’t d’haver <strong>publicat / compartit</strong> l’aplicació des d’AI Studio perquè l’adreça
              pública estigui activa al servidor i altres centres hi puguin accedir.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
            {errorMsg}
          </div>
        )}

        {step === 'form' && (
          <form onSubmit={handlePrepare} className="space-y-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Nom del centre educatiu</span>
              <input
                type="text"
                maxLength={120}
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Ex. Escola Joan Maragall"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-sky-600"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Adreça de correu electrònic del centre</span>
              <input
                type="email"
                maxLength={160}
                value={schoolEmail}
                onChange={(e) => setSchoolEmail(e.target.value)}
                placeholder="Ex. escola@xtec.cat"
                className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-sky-600"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">URL pública de l’aplicació</span>
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1.5 w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 text-slate-800 focus:outline-none focus:border-sky-600"
              />
            </label>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1">
              <div className="font-semibold text-slate-800">Enllaç independent que es generarà:</div>
              <div className="font-mono break-all text-slate-700">{previewUrl}</div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel·lar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                Revisar i enviar
              </button>
            </div>
          </form>
        )}

        {step === 'confirm' && (
          <div className="space-y-4">
            <div className="border border-amber-200 bg-amber-50/60 rounded-lg p-4 space-y-2 text-xs text-slate-800">
              <div className="font-bold text-slate-900">Confirmació d’enviament de correu amb Gmail</div>
              <p className="text-slate-600">
                S’enviarà un correu electrònic en nom teu i es desarà el centre a la teva pestanya «Centres»:
              </p>
              <div className="bg-white border border-amber-200/80 rounded-md p-3 space-y-1.5 text-[11px]">
                <div>
                  <strong>Centre:</strong> {schoolName.trim()}
                </div>
                <div>
                  <strong>Destinatari:</strong> {schoolEmail.trim().toLowerCase()}
                </div>
                <div>
                  <strong>Assumpte:</strong> Accés PACBAL Escolar · {schoolName.trim()}
                </div>
                <div className="break-all">
                  <strong>Enllaç propi:</strong> <span className="font-mono">{previewUrl}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSending}
                onClick={() => setStep('form')}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Enrere
              </button>
              <button
                type="button"
                disabled={isSending}
                onClick={handleConfirmSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {isSending ? 'Enviant correu...' : 'Confirmar i enviar correu'}
              </button>
            </div>
          </div>
        )}

        {step === 'sent' && (
          <div className="space-y-4">
            <div className="border border-emerald-200 bg-emerald-50/60 rounded-lg p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                Invitació enviada correctament a {schoolEmail.trim().toLowerCase()}
              </div>
              <p className="text-[11px] text-slate-700">
                El centre <strong>{schoolName.trim()}</strong> ja s’ha afegit a la teva pestanya «Centres». També pots
                entrar a la seva aplicació en qualsevol moment o copiar-ne l’enllaç directe:
              </p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  id="sent-centre-url-input"
                  type="text"
                  readOnly
                  value={sentUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-emerald-200 rounded-lg text-slate-800 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(sentUrl)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Copiat
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleInviteAnother}
                className="px-3.5 py-2 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
              >
                Convidar un altre centre
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Tancar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
