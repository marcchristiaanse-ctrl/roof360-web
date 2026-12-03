// Tijdelijk scherm voor onderdelen die nog gebouwd moeten worden.
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { t } from '../taal';

export default function Binnenkort({ titel }: { titel: string }) {
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text={t('common.start')} /></IonButtons>
          <IonTitle>{titel}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding">
        <p style={{ color: 'var(--r360-secondary)' }}>{t('common.comingSoon')}</p>
      </IonContent>
    </IonPage>
  );
}
