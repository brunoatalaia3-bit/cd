import React, { useState, useRef, useEffect } from 'react';
import {
  X, User, Mail, Lock, Eye, EyeOff, Camera, Upload,
  Trash2, ShieldCheck, Building2, Save, LogOut, Phone
} from 'lucide-react';
import { AdminUserSession } from '../../pages/admin/AdminPage';
import { apiAtualizarMeuPerfil, apiAlterarSenha } from '../../services/apiConfig';
import { uploadImagemOtimizada } from '../../utils/imageOptimizer';
import { carregarSessao, guardarSessao } from '../../utils/session';
import { getNivelBadge } from '../../utils/rbac';
import { SafeImage } from '../common/SafeImage';

interface AdminPerfilModalProps {
  isOpen: boolean;
  onClose: () => void;
  userSession: AdminUserSession;
  onUpdateSession: (updated: Partial<AdminUserSession>) => void;
  onShowFeedback: (msg: string) => void;
  onLogout: () => void;
}

export const AdminPerfilModal: React.FC<AdminPerfilModalProps> = ({
  isOpen,
  onClose,
  userSession,
  onUpdateSession,
  onShowFeedback,
  onLogout
}) => {
  const [nome, setNome] = useState(userSession.nome || '');
  const [cargo, setCargo] = useState(userSession.cargo || '');
  const [telefone, setTelefone] = useState((userSession as any).telefone || '');
  const [foto, setFoto] = useState<string>(userSession.foto || '');
  const [fotoDocId, setFotoDocId] = useState<number | null>((userSession as any).fotoDocId ?? null);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setNome(userSession.nome || '');
      setCargo(userSession.cargo || '');
      setTelefone((userSession as any).telefone || '');
      setFoto(userSession.foto || '');
      setFotoDocId((userSession as any).fotoDocId ?? null);
      setSenhaAtual('');
      setNovaSenha('');
      setErro(null);
      setShowPassword(false);
    }
  }, [isOpen, userSession]);

  if (!isOpen) return null;

  const handleFotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErro('Por favor selecione um ficheiro de imagem válido (JPG, PNG, WebP).');
      return;
    }

    setIsUploading(true);
    try {
      setErro(null);
      const uploaded = await uploadImagemOtimizada(file, 'avatar', 360, 360);
      setFoto(uploaded.url);
      setFotoDocId(uploaded.docId ?? null);
    } catch (err: any) {
      console.error('Erro ao enviar fotografia:', err);
      setErro(err?.message || 'Não foi possível carregar a imagem para o servidor.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveFoto = () => {
    setFoto('');
    setFotoDocId(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);

    const cleanNome = nome.trim();
    if (!cleanNome) {
      setErro('O nome completo não pode estar vazio.');
      return;
    }

    if ((senhaAtual && !novaSenha) || (!senhaAtual && novaSenha)) {
      setErro('Para alterar a palavra-passe, preencha a palavra-passe atual e a nova palavra-passe.');
      return;
    }
    if (novaSenha && novaSenha.trim().length < 8) {
      setErro('A nova palavra-passe deve ter pelo menos 8 caracteres.');
      return;
    }

    setIsSaving(true);
    try {
      const perfilRes = await apiAtualizarMeuPerfil({
        nome_completo: cleanNome,
        cargo: cargo.trim() || undefined,
        telefone: telefone.trim() || undefined,
        foto_doc_id: fotoDocId
      });

      if (!perfilRes.sucesso) {
        setErro(perfilRes.message || 'Falha ao atualizar perfil no servidor.');
        return;
      }

      if (senhaAtual && novaSenha) {
        const pwdRes = await apiAlterarSenha(senhaAtual, novaSenha.trim());
        if (!pwdRes.sucesso) {
          setErro(pwdRes.message || 'Falha ao alterar a palavra-passe.');
          return;
        }
      }

      const updatedUser = perfilRes.user || {};
      const newSession: AdminUserSession = {
        ...userSession,
        nome: updatedUser.nome || updatedUser.nome_completo || cleanNome,
        cargo: updatedUser.cargo || cargo.trim() || userSession.cargo,
        foto: updatedUser.fotoUrl || updatedUser.foto_url || updatedUser.foto || (foto || undefined),
        ...(updatedUser.telefone !== undefined ? { telefone: updatedUser.telefone } : {}),
        ...(fotoDocId !== null ? { fotoDocId } : { fotoDocId: null })
      } as AdminUserSession;

      const existingSession = carregarSessao();
      onUpdateSession(newSession);
      guardarSessao(
        newSession,
        existingSession?.token || '',
        existingSession?.activeMainTab || 'dashboard'
      );
      window.dispatchEvent(new Event('cacuaco_session_changed'));

      onShowFeedback(
        novaSenha
          ? 'Perfil institucional e palavra-passe atualizados com sucesso!'
          : 'Perfil institucional atualizado com sucesso!'
      );
      onClose();
    } catch (err: any) {
      console.error('Erro ao atualizar perfil:', err);
      setErro(`Erro ao guardar alterações: ${err?.message || 'Falha de comunicação'}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div
        className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden my-auto border border-slate-200 animate-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="perfil-modal-title"
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 bg-white shrink-0 sticky top-0 z-10">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1054A3] block">
              Administração Municipal de Cacuaco
            </span>
            <h3 id="perfil-modal-title" className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              Meu Perfil Institucional
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            title="Fechar Perfil"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {erro && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
              {erro}
            </div>
          )}

          {/* Secção de Fotografia de Perfil */}
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 p-4 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <div className="relative group shrink-0">
              {foto ? (
                <SafeImage
                  src={foto}
                  alt={userSession.nome}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover border-4 border-white shadow-md ring-2 ring-[#1054A3]/20"
                  placeholderClassName="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-blue-50 border-4 border-white shadow-md ring-2 ring-[#1054A3]/20 flex items-center justify-center text-slate-400"
                  fallbackType="person"
                />
              ) : (
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-blue-50 border-4 border-white shadow-md ring-2 ring-[#1054A3]/20 flex items-center justify-center text-slate-400">
                  <User className="w-12 h-12 text-[#1054A3]/60" />
                </div>
              )}
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-1 right-1 p-2 bg-[#1054A3] hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-full shadow-md transition-transform hover:scale-105 cursor-pointer ring-2 ring-white"
                title="Carregar ou alterar fotografia de perfil"
                aria-label="Carregar foto"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 text-center sm:text-left space-y-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900 leading-tight">Fotografia de Perfil</h4>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  A fotografia é enviada e guardada de forma segura no servidor municipal.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFotoFileChange}
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-white border border-slate-300 hover:border-[#1054A3] hover:text-[#1054A3] text-slate-700 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploading ? 'A enviar...' : foto ? 'Substituir Foto' : 'Carregar Foto'}</span>
                </button>

                {foto && (
                  <button
                    type="button"
                    onClick={handleRemoveFoto}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Nome Completo
              </label>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                className="w-full text-xs font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:bg-white focus:border-[#1054A3] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Cargo Oficial
              </label>
              <input
                type="text"
                value={cargo}
                onChange={(e) => setCargo(e.target.value)}
                className="w-full text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:bg-white focus:border-[#1054A3] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  E-mail Institucional
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    value={userSession.email}
                    disabled
                    readOnly
                    className="w-full text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 cursor-not-allowed"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Telefone
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    placeholder="+244 9..."
                    className="w-full text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 focus:bg-white focus:border-[#1054A3] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                Alterar Palavra-passe (Opcional)
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={senhaAtual}
                  onChange={(e) => setSenhaAtual(e.target.value)}
                  placeholder="Palavra-passe atual"
                  className="w-full text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl pl-9 pr-9 py-2 focus:border-[#1054A3] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  aria-label="Mostrar ou ocultar palavra-passe"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  placeholder="Nova palavra-passe (mín. 6 caracteres)"
                  className="w-full text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2 focus:border-[#1054A3] focus:outline-none"
                />
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Dados Institucionais do Perfil
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-[#1054A3] text-xs font-bold border border-blue-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1054A3] shrink-0" />
                  <span>
                    {getNivelBadge(userSession.nivel, userSession.direcaoId, userSession.instituicoesIds, userSession.instituicaoDesignada, userSession.cargo) || userSession.badge || 'Utilizador Municipal'}
                  </span>
                </span>
                {userSession.ambito && userSession.nivel !== 'admin_geral' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 text-xs font-semibold border border-amber-200">
                    <Building2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>{userSession.ambito}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Terminar Sessão Atual"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-600" />
              <span>Terminar Sessão</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving || isUploading}
                className="px-5 py-2 bg-[#1054A3] hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'A guardar...' : 'Guardar Alterações'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
