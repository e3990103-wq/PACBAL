import React, { useState } from 'react';
import { ArrowRight, Check, Copy, ExternalLink, Mail, Plus, Trash2 } from 'lucide-react';
import { CenterRecord } from '../types/pacbal';
import { getCentreBookmarkUrl, getLocalTestCentreUrl } from '../utils/centerWorkspace';

interface CentersDirectoryProps {
  centers: CenterRecord[];
  activeCentreId: string | null;
  isSignedIn: boolean;
  isLoading: boolean;
  onSignIn: () => Promise<void>;
  onOpenInviteModal: (prefill?: { centreId?: string; schoolName?: string; schoolEmail?: string }) => void;
  onEnterCenter: (center: CenterRecord) => Promise<void>;
  onDeleteCenter: (centreId: string) => Promise<void>;
}

export const CentersDirectory: React.FC<CentersDirectoryProps> = ({
  centers,
  activeCentreId,
  isSignedIn,
  isLoading,
  onSignIn,
  onOpenInviteModal,
  onEnterCenter,
  onDeleteCenter,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCopyLink = async (centreId: string) => {
    const url = getCentreBookmarkUrl(centreId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(centreId);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === centreId ? null : curr));
      }, 2200);
    } catch {
      // Fallback: ignore if clipboard restricted
    }
  };

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto my-8 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Gestió i accés als centres convidats</h2>
        <p className="text-sm text-slate-600">
          Connecta el teu compte de Google per gestionar els centres convidats, enviar-los els enllaços per correu i
          entrar directament a les aplicacions de tots els centres.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
        >
          Iniciar sessió amb Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900 font-display">Centres educatius convidats</h1>
            <p className="text-xs text-slate-600 mt-1">
              Des d’aquí pots enviar enllaços nous per correu i entrar en qualsevol moment a l’aplicació de cada
              centre per consultar o introduir dades i generar gràfiques.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenInviteModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Convidar nou centre per correu
          </button>
        </div>

        {isLoading ? (
          <div className="h-40 bg-slate-50 border border-slate-200 rounded-lg animate-pulse" />
        ) : centers.length === 0 ? (
          <div className="border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-3">
            <div className="text-sm font-semibold text-slate-900">Encara no has convidat cap centre</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Prem «Convidar nou centre per correu» per escriure el nom del centre i la seva adreça electrònica.
              S’enviarà automàticament el seu enllaç independent i apareixerà llistat aquí.
            </p>
            <button
              type="button"
              onClick={() => onOpenInviteModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              Enviar primera invitació
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-3 font-semibold">Centre educatiu</th>
                  <th className="py-3 px-3 font-semibold">Correu electrònic</th>
                  <th className="py-3 px-3 font-semibold">Grups configurats</th>
                  <th className="py-3 px-3 font-semibold">Enllaç directe</th>
                  <th className="py-3 px-3 font-semibold text-right">Accions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {centers.map((center) => {
                  const isCurrent = activeCentreId === center.centreId;
                  const centerUrl = getCentreBookmarkUrl(center.centreId);
                  const openUrl = getLocalTestCentreUrl(center.centreId);
                  return (
                    <tr key={center.centreId} className={isCurrent ? 'bg-sky-50/60' : 'hover:bg-slate-50/70'}>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{center.schoolName}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {center.inviteSentAt
                            ? `Enviat el ${new Date(center.inviteSentAt).toLocaleDateString('ca-ES')}`
                            : 'Còpia creada'}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700">{center.schoolEmail}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                        I5: {center.p5Lines} · 1r: {center.r1Lines} · 2n: {center.r2Lines}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-slate-500 truncate max-w-[200px]" title={centerUrl}>
                            #centre={center.centreId}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(center.centreId)}
                            title="Copiar enllaç del centre"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            {copiedId === center.centreId ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                Copiat
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copiar
                              </>
                            )}
                          </button>
                          <a
                            href={openUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Obrir en una pestanya nova"
                            className="p-1 text-slate-500 hover:text-slate-900 rounded"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onEnterCenter(center)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                              isCurrent
                                ? 'bg-sky-700 text-white'
                                : 'bg-slate-900 text-white hover:bg-slate-800'
                            }`}
                          >
                            {isCurrent ? 'Centre actiu' : 'Entrar al centre'}
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenInviteModal({
                                centreId: center.centreId,
                                schoolName: center.schoolName,
                                schoolEmail: center.schoolEmail,
                              })
                            }
                            title="Reenviar enllaç per correu"
                            className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === center.centreId ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteCenter(center.centreId);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-700 rounded hover:bg-rose-800 cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(center.centreId)}
                              title="Eliminar centre"
                              className="p-1.5 text-slate-500 hover:text-rose-700 bg-white border border-slate-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
