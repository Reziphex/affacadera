import { ThankYouOjigiMotion } from './FrogMotionGraphics';

export default function DoneStage({ onRestart }) {
  return (
    <section className="bento-card" aria-label="Sesi selesai dan data dibersihkan">
      <ThankYouOjigiMotion
        restartLabel="Kembali ke Standby Loket"
        onRestart={onRestart}
      />
    </section>
  );
}
