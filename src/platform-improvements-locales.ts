import type { Locale } from '../shared/config';

export const platformImprovementsEnglish = {
  playbackSpeed: 'Playback speed',
  resumedFrom: 'Resumed from {time}',
  watchUpNext: 'Up next',
  continueEpisode: 'Continue · Ep {n}',
  shortcutsHint: 'Space play/pause · ←/→ seek 10s · M mute',
  reportAction: 'Report',
  reportSeriesTitle: 'Report series',
  reportCommentTitle: 'Report comment',
  reportReasonLabel: 'Reason',
  reportReason_spam: 'Spam or misleading',
  reportReason_harassment: 'Harassment or hate',
  reportReason_copyright: 'Copyright or rights issue',
  reportReason_inappropriate: 'Inappropriate content',
  reportReason_other: 'Other',
  reportDetailsLabel: 'Additional details (optional)',
  reportDetailsPlaceholder: 'Share helpful context for our moderation team…',
  reportSubmitted: 'Report submitted. Thank you for helping keep LingYing safe.',
  reportAlreadySubmitted: 'You already have an open report for this item.',
  adminReportsTab: 'Reports & comments',
  adminReportsHeading: 'Viewer reports',
  adminCommentsHeading: 'Comment moderation',
  adminReportsOpen: 'Open',
  adminReportsResolved: 'Resolved',
  adminReportsDismissed: 'Dismissed',
  adminReportsAllTargets: 'All types',
  adminReportsSeriesTarget: 'Series',
  adminReportsCommentTarget: 'Comments',
  adminReportResolve: 'Mark resolved',
  adminReportDismiss: 'Dismiss',
  adminReportRemoveComment: 'Remove comment & resolve',
  adminReportNotePlaceholder: 'Optional moderation note…',
  adminNoReports: 'No reports match this filter.',
  adminCommentSearch: 'Search comments, authors, or series',
  adminCommentRemove: 'Remove comment',
  adminCommentReasonLabel: 'Removal reason',
  adminCommentRemoved: 'Comment removed.',
  adminNoComments: 'No comments found.',
  adminUserSearch: 'Search members by name or email',
  adminRoleAll: 'All roles',
  adminRoleViewer: 'Viewer',
  adminRolePublisher: 'Publisher',
  adminRoleAdmin: 'Admin',
  adminNoUsers: 'No members match this filter.',
  adminRequestFilterPending: 'Pending',
  adminRequestFilterAll: 'All',
  adminRequestFilterCompleted: 'Approved / Paid',
  adminRequestFilterRejected: 'Declined',
  adminExportHeading: 'Export CSV',
  adminExportFrom: 'From (UTC)',
  adminExportTo: 'To (UTC)',
  adminExportSales: 'Sales CSV',
  adminExportUsers: 'Members CSV',
  adminExportStorage: 'Storage CSV',
  adminExportWithdrawals: 'Payouts CSV',
  zeroSubscriptionNote: 'One-time unlocks only — never an auto-renewing weekly or monthly subscription.',
};

type Keys = keyof typeof platformImprovementsEnglish;
type Messages = Record<Keys, string>;

const keys = Object.keys(platformImprovementsEnglish) as Keys[];

function fromPipe(encoded: string): Messages {
  const parts = encoded.split('|');
  if (parts.length !== keys.length) throw new Error(`Locale key mismatch: expected ${keys.length}, got ${parts.length}`);
  const out = {} as Messages;
  keys.forEach((key, index) => { out[key] = parts[index]; });
  return out;
}

export const platformImprovementsMessages: Record<Locale, Messages> = {
  en: platformImprovementsEnglish,
  'zh-TW': fromPipe(
    '播放速度|已從 {time} 繼續播放|接下來看|繼續觀看 · 第 {n} 集|空白鍵 播放/暫停 · ←/→ 快轉/倒轉 10 秒 · M 靜音|檢舉|檢舉劇集|檢舉留言|檢舉原因|垃圾訊息或誤導內容|騷擾或仇恨言論|版權或權利問題|不當內容|其他|補充說明（選填）|向審核團隊提供有助判斷的資訊…|已送出檢舉，感謝協助維護靈映安全。|你已針對此項目提交尚未結案的檢舉。|檢舉與留言|觀眾檢舉|留言管理|未處理|已處理|已駁回|全部類型|劇集|留言|標記為已處理|駁回|刪除留言並結案|審核備註（選填）…|目前沒有符合條件的檢舉。|搜尋留言內容、作者或劇集|刪除留言|刪除原因|已刪除留言。|找不到符合的留言。|依名稱或電子郵件搜尋會員|全部身分|觀眾|創作者|管理員|找不到符合條件的會員。|待審核|全部|已核准／已付款|已拒絕|匯出 CSV|起始日期（UTC）|結束日期（UTC）|銷售 CSV|會員 CSV|空間申請 CSV|提款 CSV|僅為單次儲值或解鎖，絕無自動續費的每週或每月訂閱。',
  ),
  'zh-CN': fromPipe(
    '播放速度|已从 {time} 继续播放|接下来看|继续观看 · 第 {n} 集|空格键 播放/暂停 · ←/→ 快进/快退 10 秒 · M 静音|举报|举报剧集|举报评论|举报原因|垃圾信息或误导内容|骚扰或仇恨言论|版权或权利问题|不当内容|其他|补充说明（选填）|向审核团队提供有助于判断的信息…|已提交举报，感谢帮助维护灵映安全。|你已针对此项提交待处理的举报。|举报与评论|观众举报|评论管理|待处理|已处理|已驳回|全部类型|剧集|评论|标记为已处理|驳回|删除评论并结案|审核备注（选填）…|没有符合筛选条件的举报。|搜索评论内容、作者或剧集|删除评论|删除原因|评论已删除。|未找到评论。|按姓名或邮箱搜索会员|全部角色|观众|创作者|管理员|没有符合条件的会员。|待审核|全部|已批准／已付款|已拒绝|导出 CSV|开始日期（UTC）|结束日期（UTC）|销售 CSV|会员 CSV|空间申请 CSV|提现 CSV|仅为单次充值或解锁，绝无自动续费的每周或每月订阅。',
  ),
  ja: fromPipe(
    '再生速度|{time} から再開しました|次のおすすめ|続きを見る · 第{n}話|Space 再生/一時停止 · ←/→ 10秒移動 · M ミュート|報告|シリーズを報告|コメントを報告|理由|スパムまたは誤解を招く内容|嫌がらせ・ヘイト|著作権・権利の問題|不適切な内容|その他|詳細（任意）|運営チームへの補足情報を入力…|報告を送信しました。ご協力ありがとうございます。|この項目にはすでに未処理の報告があります。|報告・コメント|視聴者からの報告|コメント管理|未処理|解決済み|却下|すべての種類|シリーズ|コメント|解決済みにする|却下|コメントを削除して解決|対応メモ（任意）…|一致する報告はありません。|コメント・投稿者・シリーズを検索|コメントを削除|削除理由|コメントを削除しました。|コメントが見つかりません。|名前またはメールで会員を検索|すべての権限|視聴者|クリエイター|管理者|一致する会員はいません。|審査待ち|すべて|承認済み／支払済み|却下済み|CSVエクスポート|開始日（UTC）|終了日（UTC）|売上CSV|会員CSV|容量申請CSV|出金CSV|都度購入のみ。毎週・毎月の自動更新サブスクリプションはありません。',
  ),
  ko: fromPipe(
    '재생 속도|{time}부터 이어서 재생됨|다음 추천작|이어보기 · {n}화|Space 재생/일시정지 · ←/→ 10초 이동 · M 음소거|신고|시리즈 신고|댓글 신고|사유|스팸 또는 오해의 소지|괴롭힘 또는 혐오|저작권 또는 권리 침해|부적절한 콘텐츠|기타|추가 설명(선택)|검토 팀에 도움이 될 내용을 입력하세요…|신고가 접수되었습니다. 감사합니다.|이 항목에 대해 이미 처리 대기 중인 신고가 있습니다.|신고 및 댓글|시청자 신고|댓글 관리|미처리|처리됨|기각됨|전체 유형|시리즈|댓글|처리 완료|기각|댓글 삭제 후 완료|검토 메모(선택)…|조건에 맞는 신고가 없습니다.|댓글, 작성자 또는 시리즈 검색|댓글 삭제|삭제 사유|댓글이 삭제되었습니다.|댓글을 찾을 수 없습니다.|이름 또는 이메일로 회원 검색|전체 역할|시청자|크리에이터|관리자|조건에 맞는 회원이 없습니다.|대기 중|전체|승인됨 / 지급됨|거절됨|CSV 내보내기|시작일(UTC)|종료일(UTC)|매출 CSV|회원 CSV|저장공간 CSV|출금 CSV|일회성 충전 및 잠금 해제만 지원하며 주간·월간 자동 갱신 구독은 없습니다.',
  ),
  hi: fromPipe(
    'प्लेबैक गति|{time} से फिर शुरू हुआ|अगला सुझाव|जारी रखें · एपिसोड {n}|Space चलाएँ/रोकें · ←/→ 10 सेकंड आगे/पीछे · M म्यूट|रिपोर्ट करें|सीरीज़ की रिपोर्ट करें|टिप्पणी की रिपोर्ट करें|कारण|स्पैम या भ्रामक|उत्पीड़न या नफ़रत|कॉपीराइट या अधिकार समस्या|अनुचित सामग्री|अन्य|अतिरिक्त विवरण (वैकल्पिक)|मॉडरेशन टीम के लिए उपयोगी जानकारी लिखें…|रिपोर्ट भेज दी गई है। धन्यवाद।|आपने इस आइटम के लिए पहले से एक खुली रिपोर्ट भेजी है।|रिपोर्ट और टिप्पणियाँ|दर्शकों की रिपोर्ट|टिप्पणी मॉडरेशन|खुली|सुलझाई गई|ख़ारिज|सभी प्रकार|सीरीज़|टिप्पणियाँ|सुलझाया हुआ चिह्नित करें|ख़ारिज करें|टिप्पणी हटाएँ और सुलझाएँ|वैकल्पिक मॉडरेशन नोट…|इस फ़िल्टर से कोई रिपोर्ट नहीं मिली।|टिप्पणी, लेखक या सीरीज़ खोजें|टिप्पणी हटाएँ|हटाने का कारण|टिप्पणी हटा दी गई।|कोई टिप्पणी नहीं मिली।|नाम या ईमेल से सदस्य खोजें|सभी भूमिकाएँ|दर्शक|क्रिएटर|एडमिन|इस फ़िल्टर से कोई सदस्य नहीं मिला।|लंबित|सभी|स्वीकृत / भुगतान किया गया|अस्वीकृत|CSV निर्यात|से (UTC)|तक (UTC)|बिक्री CSV|सदस्य CSV|स्टोरेज CSV|भुगतान CSV|केवल एक बार का अनलॉक — कोई स्वतः नवीनीकृत साप्ताहिक या मासिक सदस्यता नहीं।',
  ),
  id: fromPipe(
    'Kecepatan putar|Dilanjutkan dari {time}|Berikutnya|Lanjutkan · Ep {n}|Space putar/jeda · ←/→ lompat 10 dtk · M bisukan|Laporkan|Laporkan serial|Laporkan komentar|Alasan|Spam atau menyesatkan|Pelecehan atau kebencian|Hak cipta atau pelanggaran hak|Konten tidak pantas|Lainnya|Detail tambahan (opsional)|Bagikan konteks untuk tim moderasi…|Laporan terkirim. Terima kasih telah menjaga keamanan LingYing.|Anda sudah memiliki laporan terbuka untuk item ini.|Laporan & komentar|Laporan penonton|Moderasi komentar|Terbuka|Selesai|Ditolak|Semua jenis|Serial|Komentar|Tandai selesai|Tolak|Hapus komentar & selesaikan|Catatan moderasi opsional…|Tidak ada laporan yang cocok.|Cari komentar, penulis, atau serial|Hapus komentar|Alasan penghapusan|Komentar dihapus.|Tidak ada komentar ditemukan.|Cari anggota berdasarkan nama atau email|Semua peran|Penonton|Kreator|Admin|Tidak ada anggota yang cocok.|Menunggu|Semua|Disetujui / Dibayar|Ditolak|Ekspor CSV|Dari (UTC)|Sampai (UTC)|CSV Penjualan|CSV Anggota|CSV Penyimpanan|CSV Pencairan|Hanya pembelian sekali — tidak pernah ada langganan mingguan atau bulanan otomatis.',
  ),
  'pt-BR': fromPipe(
    'Velocidade|Retomado de {time}|A seguir|Continuar · Ep {n}|Espaço reproduzir/pausar · ←/→ 10s · M silenciar|Denunciar|Denunciar série|Denunciar comentário|Motivo|Spam ou enganoso|Assédio ou ódio|Direitos autorais|Conteúdo impróprio|Outro|Detalhes adicionais (opcional)|Compartilhe informações úteis para nossa moderação…|Denúncia enviada. Obrigado por ajudar a manter a LingYing segura.|Você já tem uma denúncia aberta para este item.|Denúncias e comentários|Denúncias de espectadores|Moderação de comentários|Abertas|Resolvidas|Dispensadas|Todos os tipos|Séries|Comentários|Marcar como resolvida|Dispensar|Remover comentário e resolver|Nota de moderação opcional…|Nenhuma denúncia corresponde ao filtro.|Buscar comentários, autores ou séries|Remover comentário|Motivo da remoção|Comentário removido.|Nenhum comentário encontrado.|Buscar membros por nome ou e-mail|Todas as funções|Espectador|Criador|Admin|Nenhum membro corresponde ao filtro.|Pendentes|Todos|Aprovados / Pagos|Recusados|Exportar CSV|De (UTC)|Até (UTC)|CSV de vendas|CSV de membros|CSV de armazenamento|CSV de saques|Apenas desbloqueios avulsos — nunca há assinatura semanal ou mensal com renovação automática.',
  ),
  es: fromPipe(
    'Velocidad|Reanudado desde {time}|A continuación|Continuar · Ep {n}|Espacio reproducir/pausar · ←/→ 10s · M silenciar|Denunciar|Denunciar serie|Denunciar comentario|Motivo|Spam o engañoso|Acoso u odio|Derechos de autor|Contenido inapropiado|Otro|Detalles adicionales (opcional)|Comparte contexto útil para el equipo de moderación…|Denuncia enviada. Gracias por ayudar a mantener segura a LingYing.|Ya tienes una denuncia abierta para este elemento.|Denuncias y comentarios|Denuncias de espectadores|Moderación de comentarios|Abiertas|Resueltas|Descartadas|Todos los tipos|Series|Comentarios|Marcar como resuelta|Descartar|Eliminar comentario y resolver|Nota de moderación opcional…|No hay denuncias con este filtro.|Buscar comentarios, autores o series|Eliminar comentario|Motivo de eliminación|Comentario eliminado.|No se encontraron comentarios.|Buscar miembros por nombre o correo|Todos los roles|Espectador|Creador|Admin|No hay miembros con este filtro.|Pendientes|Todos|Aprobados / Pagados|Rechazados|Exportar CSV|Desde (UTC)|Hasta (UTC)|CSV de ventas|CSV de miembros|CSV de almacenamiento|CSV de retiros|Solo desbloqueos únicos: nunca hay suscripciones semanales ni mensuales con renovación automática.',
  ),
  ar: fromPipe(
    'سرعة التشغيل|تم الاستئناف من {time}|التالي|متابعة · الحلقة {n}|مسافة تشغيل/إيقاف · ←/→ تقديم/ترجيع 10ث · M كتم|إبلاغ|الإبلاغ عن السلسلة|الإبلاغ عن التعليق|السبب|محتوى مزعج أو مضلل|تحرش أو خطاب كراهية|حقوق النشر أو الملكية|محتوى غير لائق|أخرى|تفاصيل إضافية (اختياري)|أضف معلومات تساعد فريق المراجعة…|تم إرسال البلاغ. شكراً لمساهمتك في الحفاظ على أمان LingYing.|لديك بالفعل بلاغ مفتوح لهذا العنصر.|البلاغات والتعليقات|بلاغات المشاهدين|إدارة التعليقات|مفتوح|تم الحل|مرفوض|كل الأنواع|السلاسل|التعليقات|تحديد كمحلول|رفض|حذف التعليق والحل|ملاحظة مراجعة اختيارية…|لا توجد بلاغات مطابقة.|ابحث في التعليقات أو الكتّاب أو السلاسل|حذف التعليق|سبب الحذف|تم حذف التعليق.|لم يتم العثور على تعليقات.|ابحث عن الأعضاء بالاسم أو البريد|كل الأدوار|مشاهد|منشئ|مشرف|لا يوجد أعضاء مطابقون.|قيد الانتظار|الكل|معتمد / مدفوع|مرفوض|تصدير CSV|من (UTC)|إلى (UTC)|CSV المبيعات|CSV الأعضاء|CSV المساحة|CSV السحوبات|فتح لمرة واحدة فقط — لا توجد اشتراكات أسبوعية أو شهرية تتجدد تلقائياً.',
  ),
  bn: fromPipe(
    'প্লেব্যাক গতি|{time} থেকে আবার শুরু হয়েছে|পরবর্তী|চালিয়ে যান · পর্ব {n}|Space চালান/থামান · ←/→ ১০ সেকেন্ড · M মিউট|রিপোর্ট করুন|সিরিজ রিপোর্ট করুন|মন্তব্য রিপোর্ট করুন|কারণ|স্প্যাম বা বিভ্রান্তিকর|হয়রানি বা ঘৃণা|কপিরাইট বা অধিকার সমস্যা|অনুপযুক্ত সামগ্রী|অন্যান্য|অতিরিক্ত বিবরণ (ঐচ্ছিক)|মডারেশন টিমের জন্য সহায়ক তথ্য লিখুন…|রিপোর্ট জমা দেওয়া হয়েছে। ধন্যবাদ।|এই আইটেমের জন্য আপনার ইতিমধ্যেই একটি খোলা রিপোর্ট আছে।|রিপোর্ট ও মন্তব্য|দর্শকদের রিপোর্ট|মন্তব্য মডারেশন|খোলা|সমাধান হয়েছে|বাতিল|সব ধরন|সিরিজ|মন্তব্য|সমাধান হিসেবে চিহ্নিত করুন|বাতিল করুন|মন্তব্য মুছুন ও সমাধান করুন|ঐচ্ছিক মডারেশন নোট…|এই ফিল্টারে কোনো রিপোর্ট নেই।|মন্তব্য, লেখক বা সিরিজ খুঁজুন|মন্তব্য মুছুন|মোছার কারণ|মন্তব্য মুছে ফেলা হয়েছে।|কোনো মন্তব্য পাওয়া যায়নি।|নাম বা ইমেইল দিয়ে সদস্য খুঁজুন|সব ভূমিকা|দর্শক|ক্রিয়েটর|অ্যাডমিন|এই ফিল্টারে কোনো সদস্য নেই।|অপেক্ষমাণ|সব|অনুমোদিত / পরিশোধিত|প্রত্যাখ্যাত|CSV এক্সপোর্ট|শুরু (UTC)|শেষ (UTC)|বিক্রয় CSV|সদস্য CSV|স্টোরেজ CSV|উত্তোলন CSV|শুধুমাত্র এককালীন আনলক — কোনো স্বয়ংক্রিয় সাপ্তাহিক বা মাসিক সাবস্ক্রিপশন নেই।',
  ),
  ur: fromPipe(
    'پلے بیک رفتار|{time} سے دوبارہ شروع کیا گیا|اگلا|جاری رکھیں · قسط {n}|Space چلائیں/روکیں · ←/→ 10 سیکنڈ · M میوٹ|رپورٹ کریں|سیریز رپورٹ کریں|تبصرہ رپورٹ کریں|وجہ|اسپام یا گمراہ کن|ہراسانی یا نفرت|کاپی رائٹ یا حقوق کا مسئلہ|نامناسب مواد|دیگر|اضافی تفصیلات (اختیاری)|ماڈریشن ٹیم کے لیے مفید تفصیل لکھیں…|رپورٹ جمع ہو گئی ہے۔ شکریہ۔|اس آئٹم کے لیے آپ کی ایک کھلی رپورٹ پہلے سے موجود ہے۔|رپورٹس اور تبصرے|ناظرین کی رپورٹس|تبصرہ ماڈریشن|کھلی|حل شدہ|مسترد|تمام اقسام|سیریز|تبصرے|حل شدہ نشان زد کریں|مسترد کریں|تبصرہ حذف کریں اور حل کریں|اختیاری ماڈریشن نوٹ…|اس فلٹر کے مطابق کوئی رپورٹ نہیں۔|تبصرے، مصنف یا سیریز تلاش کریں|تبصرہ حذف کریں|حذف کرنے کی وجہ|تبصرہ حذف کر دیا گیا۔|کوئی تبصرہ نہیں ملا۔|نام یا ای میل سے ممبر تلاش کریں|تمام کردار|ناظر|تخلیق کار|ایڈمن|اس فلٹر کے مطابق کوئی ممبر نہیں۔|زیر التواء|سب|منظور شدہ / ادا شدہ|مسترد شدہ|CSV برآمد کریں|شروع (UTC)|اختتام (UTC)|فروخت CSV|ممبران CSV|اسٹوریج CSV|ادائیگیاں CSV|صرف ایک بار کا ان لاک — کوئی خودکار ہفتہ وار یا ماہانہ سبسکرپشن نہیں۔',
  ),
  vi: fromPipe(
    'Tốc độ phát|Tiếp tục từ {time}|Xem tiếp|Tiếp tục · Tập {n}|Space phát/tạm dừng · ←/→ tua 10 giây · M tắt tiếng|Báo cáo|Báo cáo loạt phim|Báo cáo bình luận|Lý do|Spam hoặc gây hiểu lầm|Quấy rối hoặc thù ghét|Bản quyền hoặc quyền sở hữu|Nội dung không phù hợp|Khác|Chi tiết bổ sung (tùy chọn)|Chia sẻ thông tin hữu ích cho đội kiểm duyệt…|Đã gửi báo cáo. Cảm ơn bạn đã góp phần giữ LingYing an toàn.|Bạn đã gửi báo cáo đang chờ xử lý cho mục này.|Báo cáo & bình luận|Báo cáo từ người xem|Kiểm duyệt bình luận|Đang mở|Đã xử lý|Đã bác bỏ|Tất cả loại|Loạt phim|Bình luận|Đánh dấu đã xử lý|Bác bỏ|Xóa bình luận & xử lý|Ghi chú kiểm duyệt (tùy chọn)…|Không có báo cáo phù hợp.|Tìm bình luận, tác giả hoặc loạt phim|Xóa bình luận|Lý do xóa|Đã xóa bình luận.|Không tìm thấy bình luận.|Tìm thành viên theo tên hoặc email|Tất cả vai trò|Người xem|Nhà sáng tạo|Quản trị|Không có thành viên phù hợp.|Chờ duyệt|Tất cả|Đã duyệt / Đã trả|Đã từ chối|Xuất CSV|Từ (UTC)|Đến (UTC)|CSV doanh thu|CSV thành viên|CSV dung lượng|CSV rút tiền|Chỉ mở khóa một lần — không bao giờ tự động gia hạn gói tuần hay tháng.',
  ),
  th: fromPipe(
    'ความเร็วการเล่น|เล่นต่อจาก {time}|เรื่องถัดไป|ดูต่อ · ตอนที่ {n}|Space เล่น/หยุด · ←/→ ข้าม 10 วิ · M ปิดเสียง|รายงาน|รายงานซีรีส์|รายงานความคิดเห็น|เหตุผล|สแปมหรือทำให้เข้าใจผิด|การคุกคามหรือความเกลียดชัง|ลิขสิทธิ์หรือปัญหาสิทธิ์|เนื้อหาไม่เหมาะสม|อื่นๆ|รายละเอียดเพิ่มเติม (ไม่บังคับ)|ระบุข้อมูลที่เป็นประโยชน์ต่อทีมตรวจสอบ…|ส่งรายงานแล้ว ขอบคุณที่ช่วยดูแลความปลอดภัยของ LingYing|คุณมีรายงานที่ยังเปิดอยู่สำหรับรายการนี้แล้ว|รายงานและความคิดเห็น|รายงานจากผู้ชม|จัดการความคิดเห็น|เปิดอยู่|แก้ไขแล้ว|ยกเลิก|ทุกประเภท|ซีรีส์|ความคิดเห็น|ทำเครื่องหมายว่าแก้ไขแล้ว|ปฏิเสธ|ลบความคิดเห็นและปิดเรื่อง|บันทึกผู้ดูแล (ไม่บังคับ)…|ไม่มีรายงานที่ตรงกับตัวกรอง|ค้นหาความคิดเห็น ผู้เขียน หรือซีรีส์|ลบความคิดเห็น|เหตุผลในการลบ|ลบความคิดเห็นแล้ว|ไม่พบความคิดเห็น|ค้นหาสมาชิกด้วยชื่อหรืออีเมล|ทุกบทบาท|ผู้ชม|ครีเอเตอร์|ผู้ดูแลระบบ|ไม่พบสมาชิกที่ตรงกับตัวกรอง|รอดำเนินการ|ทั้งหมด|อนุมัติ / จ่ายแล้ว|ปฏิเสธแล้ว|ส่งออก CSV|ตั้งแต่ (UTC)|ถึง (UTC)|CSV ยอดขาย|CSV สมาชิก|CSV พื้นที่เก็บข้อมูล|CSV การถอนเงิน|ปลดล็อกแบบจ่ายครั้งเดียวเท่านั้น ไม่มีการสมัครสมาชิกรายสัปดาห์หรือรายเดือนแบบต่ออายุอัตโนมัติ',
  ),
  fil: fromPipe(
    'Bilis ng pag-play|Ipinagpatuloy mula {time}|Susunod|Ituloy · Ep {n}|Space play/pause · ←/→ 10s · M mute|I-report|I-report ang serye|I-report ang komento|Dahilan|Spam o mapanlinlang|Panliligalig o poot|Copyright o isyu sa karapatan|Hindi angkop na nilalaman|Iba pa|Karagdagang detalye (opsyonal)|Magbahagi ng konteksto para sa moderation team…|Naipadala na ang report. Salamat sa pagtulong sa kaligtasan ng LingYing.|May nakabukas ka nang report para sa item na ito.|Mga report at komento|Mga report ng manonood|Moderasyon ng komento|Bukas|Nalutas|Ibinasura|Lahat ng uri|Serye|Mga komento|Markahang nalutas|Ibasura|Alisin ang komento at lutasin|Opsyonal na tala ng moderasyon…|Walang report na tumutugma.|Maghanap ng komento, may-akda, o serye|Alisin ang komento|Dahilan ng pag-alis|Naalis na ang komento.|Walang nahanap na komento.|Maghanap ng miyembro ayon sa pangalan o email|Lahat ng tungkulin|Manonood|Creator|Admin|Walang miyembrong tumutugma.|Nakabinbin|Lahat|Naaprubahan / Bayad|Tinanggihan|I-export ang CSV|Mula (UTC)|Hanggang (UTC)|CSV ng benta|CSV ng miyembro|CSV ng storage|CSV ng payout|Isang beses na unlock lang — walang awtomatikong lingguhan o buwanang subscription.',
  ),
  tr: fromPipe(
    'Oynatma hızı|{time} noktasından devam edildi|Sıradaki|Devam et · Böl. {n}|Boşluk oynat/duraklat · ←/→ 10 sn · M sessiz|Bildir|Diziyi bildir|Yorumu bildir|Neden|Spam veya yanıltıcı|Taciz veya nefret|Telif hakkı sorunu|Uygunsuz içerik|Diğer|Ek ayrıntılar (isteğe bağlı)|Moderasyon ekibine yardımcı olacak bilgileri paylaşın…|Bildiriminiz gönderildi. LingYing’i güvende tuttuğunuz için teşekkürler.|Bu öğe için zaten açık bir bildiriminiz var.|Bildirimler ve yorumlar|İzleyici bildirimleri|Yorum moderasyonu|Açık|Çözüldü|Reddedildi|Tüm türler|Diziler|Yorumlar|Çözüldü işaretle|Reddet|Yorumu kaldır ve çöz|İsteğe bağlı moderasyon notu…|Bu filtreyle eşleşen bildirim yok.|Yorum, yazar veya dizi ara|Yorumu kaldır|Kaldırma nedeni|Yorum kaldırıldı.|Yorum bulunamadı.|Ad veya e-posta ile üye ara|Tüm roller|İzleyici|İçerik üretici|Yönetici|Bu filtreyle eşleşen üye yok.|Bekleyen|Tümü|Onaylandı / Ödendi|Reddedildi|CSV dışa aktar|Başlangıç (UTC)|Bitiş (UTC)|Satış CSV|Üyeler CSV|Depolama CSV|Ödemeler CSV|Yalnızca tek seferlik açma — otomatik yenilenen haftalık veya aylık abonelik yoktur.',
  ),
  ru: fromPipe(
    'Скорость|Продолжено с {time}|Далее|Продолжить · Сер. {n}|Пробел пауза · ←/→ 10 с · M без звука|Пожаловаться|Пожаловаться на сериал|Пожаловаться на комментарий|Причина|Спам или ввод в заблуждение|Оскорбления или вражда|Нарушение авторских прав|Неприемлемый контент|Другое|Подробности (необязательно)|Добавьте контекст для команды модерации…|Жалоба отправлена. Спасибо, что помогаете сохранять безопасность LingYing.|У вас уже есть открытая жалоба по этому пункту.|Жалобы и комментарии|Жалобы зрителей|Модерация комментариев|Открытые|Решённые|Отклонённые|Все типы|Сериалы|Комментарии|Отметить решённой|Отклонить|Удалить комментарий и решить|Заметка модератора (необязательно)…|Жалоб по этому фильтру нет.|Поиск комментариев, авторов или сериалов|Удалить комментарий|Причина удаления|Комментарий удалён.|Комментарии не найдены.|Поиск участников по имени или email|Все роли|Зритель|Автор|Админ|Участники не найдены.|Ожидают|Все|Одобрено / Выплачено|Отклонено|Экспорт CSV|С (UTC)|По (UTC)|Продажи CSV|Участники CSV|Хранилище CSV|Выплаты CSV|Только разовые покупки — никаких автопродлеваемых недельных или месячных подписок.',
  ),
  fr: fromPipe(
    'Vitesse|Repris à {time}|À suivre|Continuer · Ép. {n}|Espace lecture/pause · ←/→ 10s · M muet|Signaler|Signaler la série|Signaler le commentaire|Motif|Spam ou trompeur|Harcèlement ou haine|Droits d’auteur|Contenu inapproprié|Autre|Détails supplémentaires (facultatif)|Ajoutez du contexte pour l’équipe de modération…|Signalement envoyé. Merci d’aider à protéger LingYing.|Vous avez déjà un signalement ouvert pour cet élément.|Signalements et commentaires|Signalements des spectateurs|Modération des commentaires|Ouverts|Résolus|Rejetés|Tous les types|Séries|Commentaires|Marquer résolu|Rejeter|Supprimer le commentaire et résoudre|Note de modération (facultatif)…|Aucun signalement ne correspond.|Rechercher commentaires, auteurs ou séries|Supprimer le commentaire|Motif de suppression|Commentaire supprimé.|Aucun commentaire trouvé.|Rechercher des membres par nom ou e-mail|Tous les rôles|Spectateur|Créateur|Admin|Aucun membre ne correspond.|En attente|Tous|Approuvés / Payés|Refusés|Exporter CSV|Du (UTC)|Au (UTC)|CSV ventes|CSV membres|CSV stockage|CSV retraits|Déblocages uniques uniquement — jamais d’abonnement hebdomadaire ou mensuel à renouvellement automatique.',
  ),
  de: fromPipe(
    'Geschwindigkeit|Fortgesetzt ab {time}|Als Nächstes|Weiter · Folge {n}|Leertaste Pause · ←/→ 10s · M stumm|Melden|Serie melden|Kommentar melden|Grund|Spam oder irreführend|Belästigung oder Hass|Urheberrecht|Unangemessener Inhalt|Sonstiges|Weitere Angaben (optional)|Teile hilfreiche Hinweise für das Moderationsteam…|Meldung gesendet. Danke, dass du LingYing sicher hältst.|Für diesen Eintrag hast du bereits eine offene Meldung.|Meldungen & Kommentare|Zuschauermeldungen|Kommentarmoderation|Offen|Gelöst|Abgelehnt|Alle Typen|Serien|Kommentare|Als gelöst markieren|Ablehnen|Kommentar entfernen & lösen|Optionale Moderationsnotiz…|Keine Meldungen für diesen Filter.|Kommentare, Autoren oder Serien suchen|Kommentar entfernen|Grund für Entfernung|Kommentar entfernt.|Keine Kommentare gefunden.|Mitglieder nach Name oder E-Mail suchen|Alle Rollen|Zuschauer|Creator|Admin|Keine Mitglieder für diesen Filter.|Ausstehend|Alle|Genehmigt / Bezahlt|Abgelehnt|CSV exportieren|Von (UTC)|Bis (UTC)|Umsatz-CSV|Mitglieder-CSV|Speicher-CSV|Auszahlungen-CSV|Nur einmalige Freischaltungen — niemals ein automatisch verlängertes Wochen- oder Monatsabo.',
  ),
  ms: fromPipe(
    'Kelajuan main|Disambung dari {time}|Seterusnya|Sambung · Ep {n}|Space main/jeda · ←/→ 10 saat · M bisu|Laporkan|Laporkan siri|Laporkan komen|Sebab|Spam atau mengelirukan|Gangguan atau kebencian|Hak cipta atau isu hak|Kandungan tidak sesuai|Lain-lain|Butiran tambahan (pilihan)|Kongsi konteks berguna untuk pasukan moderasi…|Laporan dihantar. Terima kasih kerana membantu menjaga keselamatan LingYing.|Anda sudah mempunyai laporan terbuka untuk item ini.|Laporan & komen|Laporan penonton|Moderasi komen|Terbuka|Selesai|Ditolak|Semua jenis|Siri|Komen|Tandakan selesai|Tolak|Padam komen & selesaikan|Nota moderasi pilihan…|Tiada laporan sepadan.|Cari komen, pengarang atau siri|Padam komen|Sebab pemadaman|Komen dipadam.|Tiada komen ditemui.|Cari ahli mengikut nama atau e-mel|Semua peranan|Penonton|Pencipta|Admin|Tiada ahli sepadan.|Menunggu|Semua|Diluluskan / Dibayar|Ditolak|Eksport CSV|Dari (UTC)|Hingga (UTC)|CSV Jualan|CSV Ahli|CSV Storan|CSV Pengeluaran|Buka kunci sekali sahaja — tiada langganan mingguan atau bulanan yang diperbaharui secara automatik.',
  ),
  ta: fromPipe(
    'இயக்க வேகம்|{time}-இல் இருந்து தொடரப்பட்டது|அடுத்து|தொடரவும் · அத். {n}|Space இயக்கு/நிறுத்து · ←/→ 10 வினாடி · M ஒலியடக்கு|புகாரளி|தொடரைப் புகாரளி|கருத்தைப் புகாரளி|காரணம்|ஸ்பேம் அல்லது தவறான தகவல்|தொல்லை அல்லது வெறுப்பு|பதிப்புரிமைப் பிரச்சினை|தகாத உள்ளடக்கம்|மற்றவை|கூடுதல் விவரங்கள் (விருப்பம்)|மதிப்பாய்வு குழுவுக்கு உதவும் தகவலைப் பகிரவும்…|புகார் சமர்ப்பிக்கப்பட்டது. LingYing பாதுகாப்பிற்கு உதவியமைக்கு நன்றி.|இந்த உருப்படிக்கு ஏற்கனவே திறந்த புகார் உள்ளது.|புகார்கள் மற்றும் கருத்துகள்|பார்வையாளர் புகார்கள்|கருத்து மதிப்பாய்வு|திறந்தவை|தீர்க்கப்பட்டவை|நிராகரிக்கப்பட்டவை|அனைத்து வகைகளும்|தொடர்கள்|கருத்துகள்|தீர்க்கப்பட்டதாகக் குறி|நிராகரி|கருத்தை நீக்கித் தீர்க்கவும்|விருப்பக் குறிப்பு…|இந்த வடிப்பானுக்குப் புகார்கள் இல்லை.|கருத்துகள், ஆசிரியர் அல்லது தொடரைத் தேடு|கருத்தை நீக்கு|நீக்கும் காரணம்|கருத்து நீக்கப்பட்டது.|கருத்துகள் எதுவும் இல்லை.|பெயர் அல்லது மின்னஞ்சலால் உறுப்பினர்களைத் தேடு|அனைத்துப் பங்குகளும்|பார்வையாளர்|படைப்பாளர்|நிர்வாகி|பொருந்தும் உறுப்பினர்கள் இல்லை.|நிலுவையில்|அனைத்தும்|அங்கீகரிக்கப்பட்டது / செலுத்தப்பட்டது|நிராகரிக்கப்பட்டது|CSV ஏற்றுமதி|தொடக்கம் (UTC)|முடிவு (UTC)|விற்பனை CSV|உறுப்பினர்கள் CSV|சேமிப்பகம் CSV|பணம் எடுப்பு CSV|ஒருமுறை திறப்பு மட்டுமே — தானாகப் புதுப்பிக்கப்படும் வாராந்திர அல்லது மாதாந்திர சந்தா இல்லை.',
  ),
};
