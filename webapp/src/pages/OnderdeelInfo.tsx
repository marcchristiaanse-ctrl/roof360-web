// "Meer informatie" over een onderdeel dat (nog) niet aan staat voor dit bedrijf.
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useParams } from 'react-router-dom';
import { t } from '../taal';
import { statusVoorBedrijf, vindOnderdeel } from '../onderdelen';
import { onderdeelIcoon } from './Home';
import './Home.css';

export default function OnderdeelInfo() {
  const { code } = useParams<{ code: string }>();
  const o = vindOnderdeel(code);
  const status = o ? statusVoorBedrijf(o.code) : 'uit';
  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/" text={t('common.start')} /></IonButtons>
          <IonTitle>{o ? t(o.naam) : t('home.modules.title')}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding r360-home">
        {o && <div className="r360-info">
          <div className="r360-info__head">
            <span className="r360-module__icon">{onderdeelIcoon[o.code]}</span>
            <h2>{t(o.naam)}</h2>
          </div>
          <p>{t(o.uitleg)}</p>
          <ul>{o.punten.map(p => <li key={p}>{t(p)}</li>)}</ul>
          <p className="r360-info__status">
            {t(status === 'aan' ? 'module.info.on' : status === 'binnenkort' ? 'module.info.soon' : 'module.info.off')}
          </p>
        </div>}
      </IonContent>
    </IonPage>
  );
}
