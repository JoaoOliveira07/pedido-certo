"use client";

import { places, type Breakage, type Scene, type Token } from "@/lib/journey";
import { BankIcon, BellIcon, BoxIcon, CheckIcon, CoinIcon, HomeIcon, PhoneIcon, ShopIcon, StockIcon, WarnIcon } from "./icons";

const placeIcon = [PhoneIcon, BankIcon, ShopIcon, StockIcon, HomeIcon];
const tokenIcon: Record<Token, () => React.ReactElement> = { coin: CoinIcon, bell: BellIcon, box: BoxIcon, check: CheckIcon };

interface Props {
  /** Cenas já tocadas, com a atual por último. */
  past: Scene[];
  running: boolean;
  breakage: Breakage | null;
  /** Caixas que chegaram; null enquanto não terminou. */
  delivered: number | null;
}

/** O caminho do pagamento. Tudo o que acende aqui vem das cenas; o componente não decide nada. */
export function FlowTrack({ past, running, breakage, delivered }: Props) {
  const now = running ? past.at(-1) : undefined;
  const arrived = running && now?.from !== undefined ? past.slice(0, -1) : past;
  const visited = (place: number) => arrived.some((s) => s.at === place || s.from === place) || now?.from === place;
  // vale a última viagem do trecho: se ela se perdeu, o trecho volta a aparecer quebrado
  const travelled = (leg: number) => {
    const last = past.findLast((s) => s.from !== undefined && Math.min(s.from, s.at) === leg);
    return last !== undefined && !last.lost && arrived.includes(last);
  };
  const separated = arrived.filter((s) => s.text === "O estoque separa uma caixa").length;
  const TokenIcon = now?.token ? tokenIcon[now.token] : null;
  const crashed = now?.at === 2 && now.from === undefined && now.tone === "fail";

  return (
    <div className="flow">
      {places.slice(0, -1).map((name, leg) => (
        <span
          key={name}
          className="leg"
          data-lit={travelled(leg) ? "" : undefined}
          data-broken={breakage?.leg === leg ? "" : undefined}
          style={{ "--i": leg } as React.CSSProperties}
        >
          {breakage?.leg === leg && (
            <span className="badge" key={breakage.id}>
              <WarnIcon />
              {breakage.badge}
            </span>
          )}
        </span>
      ))}

      {places.map((name, place) => {
        const Icon = placeIcon[place]!;
        const broken = breakage?.place === place;
        return (
          <div
            key={name}
            className="place"
            style={{ "--i": place } as React.CSSProperties}
            data-lit={visited(place) ? "" : undefined}
            data-now={
              now && now.from === undefined && now.at === place ? now.tone : delivered === 0 && place === 2 ? "fail" : undefined
            }
            data-broken={broken ? "" : undefined}
            data-crashed={place === 2 && crashed ? "" : undefined}
          >
            <span className="place-icon">
              <Icon />
              {broken && (
                <span className="badge" key={breakage.id}>
                  <WarnIcon />
                  {breakage.badge}
                </span>
              )}
              {place === 3 && separated > 0 && delivered === null && <span className="count">{separated}</span>}
            </span>
            <span className="place-name">{name}</span>
            {place === 4 && delivered !== null && (
              <span className="doorstep" role="img" aria-label={`${delivered} ${delivered === 1 ? "caixa entregue" : "caixas entregues"}`}>
                {delivered === 0 ? <em>nada</em> : Array.from({ length: delivered }, (_, i) => <span key={i} data-extra={i > 0 ? "" : undefined}><BoxIcon /></span>)}
              </span>
            )}
          </div>
        );
      })}

      {now && TokenIcon && (
        <span
          key={past.length}
          className="token"
          data-tone={now.tone}
          data-token={now.token}
          data-lost={now.lost ? "" : undefined}
          aria-hidden="true"
          style={{ "--from": now.from, "--to": now.at, "--ms": `${now.ms}ms` } as React.CSSProperties}
        >
          <TokenIcon />
        </span>
      )}
    </div>
  );
}
