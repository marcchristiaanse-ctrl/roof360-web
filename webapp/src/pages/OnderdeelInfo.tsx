// "Meer informatie" over een onderdeel dat (nog) niet aan staat voor dit bedrijf.
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useParams } from 'react-router-dom';
import { locale, t } from '../taal';
import { abonnementVan, statusVoorBedrijf, useAbonnementen, vindOnderdeel } from '../onderdelen';
import { onderdeelIcoon } from './Home';
import './Home.css';

export default function OnderdeelInfo() {
  const { code } = useParams<{ code: string }>();
  const o = vindOnderdeel(code);
  const abon = useAbonnementen();
  const status = o ? statusVoorBedrijf(o.code, abon) : 'uit';
  const heeft = o ? abonnementVan(o.code, abon) : undefined;
  const tekst = status === 'aan' ? 'module.info.on'
    : status === 'binnenkort' ? (heeft ? 'module.info.soonOwned' : 'module.info.soon') : 'module.info.off';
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
            {t(tekst)}
            {heeft?.tot && <> {heeft.status === 'trial' ? t('module.status.trial') : t('module.info.until')}{' '}
              {new Date(heeft.tot).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}.</>}
          </p>
        </div>}
      </IonContent>
    </IonPage>
  );
}
