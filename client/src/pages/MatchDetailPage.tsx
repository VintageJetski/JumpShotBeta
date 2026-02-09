import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Trophy, Crosshair, Bomb, Shield, Swords, Clock, MapPin, Calendar, Users, ChevronDown, ChevronUp } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import LazyPlayerImage from '@/components/ui/LazyPlayerImage';

interface MatchRound {
  roundNum: number;
  ctTeam: string;
  tTeam: string;
  winner: string;
  winnerTeam: string;
  ctEquipValue: number;
  tEquipValue: number;
  ctBuyType: string;
  tBuyType: string;
  reason: string;
  bombPlant: boolean;
  bombSite: string;
  clutches: Array<{
    playerSteamId: string;
    playerName: string;
    opponents: number;
    won: boolean;
    side: string;
  }>;
}

interface MatchPlayer {
  steamId: string;
  name: string;
  team: string;
  teamId: number;
  playerImageUrl: string | null;
  tRole: string;
  ctRole: string;
}

interface MatchDetail {
  fileId: number;
  matchName: string;
  mapName: string;
  matchDate: string;
  gameNumber: string;
  eventName: string;
  winnerTeamName: string;
  defeatedTeamName: string;
  winnerScore: number;
  defeatedScore: number;
  rounds: MatchRound[];
  players: MatchPlayer[];
}

function formatBuyType(buyType: string): string {
  if (!buyType) return '';
  return buyType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function formatReason(reason: string): string {
  const map: Record<string, string> = {
    'ct_killed': 'CT Eliminated',
    't_killed': 'T Eliminated',
    'bomb_exploded': 'Bomb Exploded',
    'bomb_defused': 'Bomb Defused',
    'time_ran_out': 'Time Expired',
  };
  return map[reason] || reason.replace(/_/g, ' ');
}

function getReasonIcon(reason: string) {
  if (reason === 'bomb_exploded') return <Bomb className="w-3 h-3 text-orange-400" />;
  if (reason === 'bomb_defused') return <Shield className="w-3 h-3 text-blue-400" />;
  if (reason === 'time_ran_out') return <Clock className="w-3 h-3 text-gray-400" />;
  return <Crosshair className="w-3 h-3 text-red-400" />;
}

function EconomyChart({ rounds, ctTeamName, tTeamName }: { rounds: MatchRound[]; ctTeamName: string; tTeamName: string }) {
  const maxEquip = Math.max(...rounds.map(r => Math.max(r.ctEquipValue, r.tEquipValue)), 1);

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-muted-foreground mb-2">
        <span className="text-blue-400">{ctTeamName} (CT)</span>
        <span className="text-yellow-400">{tTeamName} (T)</span>
      </div>
      {rounds.map(round => {
        const ctPct = (round.ctEquipValue / maxEquip) * 100;
        const tPct = (round.tEquipValue / maxEquip) * 100;
        const ctWon = round.winnerTeam === round.ctTeam;
        return (
          <div key={round.roundNum} className="flex items-center gap-2 h-5">
            <span className="text-[10px] text-muted-foreground w-5 text-right shrink-0">R{round.roundNum}</span>
            <div className="flex-1 flex items-center gap-1">
              <div className="flex-1 flex justify-end">
                <div
                  className={`h-3 rounded-sm ${ctWon ? 'bg-blue-500' : 'bg-blue-500/30'}`}
                  style={{ width: `${ctPct}%` }}
                />
              </div>
              <div className="w-px h-4 bg-border shrink-0" />
              <div className="flex-1">
                <div
                  className={`h-3 rounded-sm ${!ctWon ? 'bg-yellow-500' : 'bg-yellow-500/30'}`}
                  style={{ width: `${tPct}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function MatchDetailPage() {
  const params = useParams();
  const fileId = params.fileId;
  const roundParam = new URLSearchParams(window.location.search).get('round');
  const parsedRound = roundParam ? parseInt(roundParam, 10) : NaN;
  const targetRound = Number.isFinite(parsedRound) && parsedRound > 0 ? parsedRound : null;
  const [expandedRound, setExpandedRound] = useState<number | null>(targetRound);
  const [showAllRounds, setShowAllRounds] = useState(targetRound !== null && targetRound > 24);
  const hasScrolled = useRef(false);

  const { data: match, isLoading, error } = useQuery<MatchDetail>({
    queryKey: ['/api/match-detail', fileId],
    queryFn: () => fetch(`/api/match-detail/${fileId}`).then(r => r.json()),
    enabled: !!fileId,
  });

  useEffect(() => {
    if (match && targetRound && !hasScrolled.current) {
      const roundExists = match.rounds.some(r => r.roundNum === targetRound);
      if (!roundExists) {
        setExpandedRound(null);
        setShowAllRounds(false);
        return;
      }
      hasScrolled.current = true;
      const tryScroll = (attempts: number) => {
        requestAnimationFrame(() => {
          const el = document.getElementById(`round-tile-${targetRound}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else if (attempts > 0) {
            setTimeout(() => tryScroll(attempts - 1), 100);
          }
        });
      };
      tryScroll(5);
    }
  }, [match, targetRound]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (error || !match || match.fileId === undefined) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-6xl mx-auto">
          <Link href="/team-analysis">
            <a className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6">
              <ArrowLeft className="w-4 h-4" /> Back to Team Analysis
            </a>
          </Link>
          <Card className="border-destructive/50">
            <CardContent className="p-8 text-center">
              <p className="text-destructive text-lg">Match not found</p>
              <p className="text-muted-foreground mt-2">File ID {fileId} does not exist in the database.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const firstRound = match.rounds[0];
  const ctTeamName = firstRound?.ctTeam || '';
  const tTeamName = firstRound?.tTeam || '';

  const ctPlayers = match.players.filter(p => p.team === ctTeamName);
  const tPlayers = match.players.filter(p => p.team === tTeamName);

  if (ctPlayers.length === 0 && tPlayers.length === 0) {
    const winnerTeamId = match.players.find(p => p.team === match.winnerTeamName)?.teamId;
    match.players.forEach(p => {
      if (p.team === match.winnerTeamName || p.team === match.defeatedTeamName) return;
      if (p.teamId === winnerTeamId) {
        (ctPlayers.length <= tPlayers.length ? ctPlayers : tPlayers).push(p);
      }
    });
  }

  let ctScore = 0;
  let tScore = 0;
  match.rounds.forEach(r => {
    if (r.winnerTeam === ctTeamName) ctScore++;
    else if (r.winnerTeam === tTeamName) tScore++;
  });

  const firstHalfRounds = match.rounds.filter(r => r.roundNum <= 12);
  const secondHalfRounds = match.rounds.filter(r => r.roundNum >= 13 && r.roundNum <= 24);
  const otRounds = match.rounds.filter(r => r.roundNum > 24);

  const ctFirstHalf = firstHalfRounds.filter(r => r.winnerTeam === ctTeamName).length;
  const tFirstHalf = firstHalfRounds.filter(r => r.winnerTeam === tTeamName).length;
  const ctSecondHalf = secondHalfRounds.filter(r => r.winnerTeam === ctTeamName).length;
  const tSecondHalf = secondHalfRounds.filter(r => r.winnerTeam === tTeamName).length;

  const displayedRounds = showAllRounds ? match.rounds : match.rounds.slice(0, 24);

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <Link href="/team-analysis">
          <a className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to Team Analysis
          </a>
        </Link>

        <Card className="bg-card/80 border-border/50 overflow-hidden">
          <div className="relative">
            <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 via-transparent to-yellow-500/5" />
            <CardContent className="p-6 relative">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {match.eventName && <Badge variant="outline" className="text-xs">{match.eventName}</Badge>}
                  {match.matchDate && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(match.matchDate).toLocaleDateString()}
                    </span>
                  )}
                  {match.gameNumber && <span>Map {match.gameNumber.replace('m', '')}</span>}
                </div>
                <Badge variant="outline" className="flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {match.mapName}
                </Badge>
              </div>

              <div className="flex items-center justify-center gap-8">
                <div className="text-right flex-1">
                  <div className="flex items-center justify-end gap-2">
                    {match.winnerTeamName === ctTeamName && <Trophy className="w-4 h-4 text-yellow-400" />}
                    <h2 className="text-2xl font-bold">{ctTeamName}</h2>
                  </div>
                  <p className="text-xs text-blue-400 mt-1">CT Side (1st Half)</p>
                </div>

                <div className="text-center">
                  <div className="text-4xl font-bold tabular-nums">
                    <span className={ctScore > tScore ? 'text-green-400' : 'text-muted-foreground'}>{ctScore}</span>
                    <span className="text-muted-foreground mx-2">:</span>
                    <span className={tScore > ctScore ? 'text-green-400' : 'text-muted-foreground'}>{tScore}</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 space-x-3">
                    <span>{ctFirstHalf}-{tFirstHalf}</span>
                    <span className="text-border">|</span>
                    <span>{ctSecondHalf}-{tSecondHalf}</span>
                    {otRounds.length > 0 && (
                      <>
                        <span className="text-border">|</span>
                        <span className="text-orange-400">OT</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-left flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-2xl font-bold">{tTeamName}</h2>
                    {match.winnerTeamName === tTeamName && <Trophy className="w-4 h-4 text-yellow-400" />}
                  </div>
                  <p className="text-xs text-yellow-400 mt-1">T Side (1st Half)</p>
                </div>
              </div>
            </CardContent>
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="bg-card/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-400" /> {ctTeamName}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(ctPlayers.length > 0 ? ctPlayers : match.players.filter(p => p.team === match.winnerTeamName || p.team === match.defeatedTeamName).slice(0, 5)).map(player => (
                <div key={player.steamId} className="flex items-center gap-3 p-2 rounded bg-background/50">
                  <LazyPlayerImage playerName={player.name} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{player.name}</p>
                    <div className="flex gap-1">
                      {player.ctRole && <Badge variant="outline" className="text-[10px] h-4 px-1 text-blue-400 border-blue-400/30">{player.ctRole}</Badge>}
                      {player.tRole && player.tRole !== player.ctRole && <Badge variant="outline" className="text-[10px] h-4 px-1 text-yellow-400 border-yellow-400/30">{player.tRole}</Badge>}
                    </div>
                  </div>
                </div>
              ))}
              {ctPlayers.length === 0 && <p className="text-xs text-muted-foreground">No roster data available</p>}
            </CardContent>
          </Card>

          <Card className="bg-card/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-yellow-400" /> {tTeamName}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(tPlayers.length > 0 ? tPlayers : []).map(player => (
                <div key={player.steamId} className="flex items-center gap-3 p-2 rounded bg-background/50">
                  <LazyPlayerImage playerName={player.name} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{player.name}</p>
                    <div className="flex gap-1">
                      {player.ctRole && <Badge variant="outline" className="text-[10px] h-4 px-1 text-blue-400 border-blue-400/30">{player.ctRole}</Badge>}
                      {player.tRole && player.tRole !== player.ctRole && <Badge variant="outline" className="text-[10px] h-4 px-1 text-yellow-400 border-yellow-400/30">{player.tRole}</Badge>}
                    </div>
                  </div>
                </div>
              ))}
              {tPlayers.length === 0 && <p className="text-xs text-muted-foreground">No roster data available</p>}
            </CardContent>
          </Card>
        </div>

        <Card className="bg-card/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Swords className="w-4 h-4" /> Round Timeline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-3 px-1">
              <span className="text-blue-400 font-medium">{ctTeamName}</span>
              <span className="text-yellow-400 font-medium">{tTeamName}</span>
            </div>

            <div className="flex flex-wrap gap-1 mb-4">
              {match.rounds.map(round => {
                const ctWon = round.winnerTeam === round.ctTeam;
                const isBombRound = round.bombPlant;
                const isClutch = round.clutches.length > 0;
                return (
                  <button
                    key={round.roundNum}
                    id={`round-tile-${round.roundNum}`}
                    onClick={() => setExpandedRound(expandedRound === round.roundNum ? null : round.roundNum)}
                    className={`
                      w-7 h-7 rounded text-[10px] font-bold flex items-center justify-center relative
                      transition-all cursor-pointer border
                      ${expandedRound === round.roundNum ? 'ring-2 ring-primary scale-110' : ''}
                      ${ctWon
                        ? 'bg-blue-500/20 text-blue-400 border-blue-500/30 hover:bg-blue-500/30'
                        : 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/30'
                      }
                    `}
                  >
                    {round.roundNum}
                    {isBombRound && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-orange-400" />}
                    {isClutch && <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-purple-400" />}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-3 text-[10px] text-muted-foreground mb-4">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500/50" /> CT Win</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-500/50" /> T Win</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-400" /> Bomb Plant</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400" /> Clutch</span>
            </div>

            {expandedRound && (() => {
              const round = match.rounds.find(r => r.roundNum === expandedRound);
              if (!round) return null;
              const ctWon = round.winnerTeam === round.ctTeam;
              return (
                <Card className="mb-4 bg-background/80 border-border/50">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold">Round {round.roundNum}</h4>
                      <div className="flex items-center gap-2">
                        {getReasonIcon(round.reason)}
                        <span className="text-xs text-muted-foreground">{formatReason(round.reason)}</span>
                        <Badge className={`text-[10px] ${ctWon ? 'bg-blue-500/20 text-blue-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                          {round.winnerTeam} wins
                        </Badge>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="text-blue-400 font-medium mb-1">{round.ctTeam} (CT)</p>
                        <p className="text-muted-foreground">Equipment: ${round.ctEquipValue.toLocaleString()}</p>
                        <p className="text-muted-foreground">Buy: {formatBuyType(round.ctBuyType)}</p>
                      </div>
                      <div>
                        <p className="text-yellow-400 font-medium mb-1">{round.tTeam} (T)</p>
                        <p className="text-muted-foreground">Equipment: ${round.tEquipValue.toLocaleString()}</p>
                        <p className="text-muted-foreground">Buy: {formatBuyType(round.tBuyType)}</p>
                      </div>
                    </div>
                    {round.bombPlant && (
                      <div className="mt-2 flex items-center gap-1 text-xs">
                        <Bomb className="w-3 h-3 text-orange-400" />
                        <span className="text-orange-400">Bomb planted{round.bombSite ? ` at ${round.bombSite.toUpperCase()}` : ''}</span>
                      </div>
                    )}
                    {round.clutches.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {round.clutches.map((c, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs">
                            <Crosshair className="w-3 h-3 text-purple-400" />
                            <span className={c.won ? 'text-green-400' : 'text-red-400'}>
                              {c.playerName || 'Unknown'} 1v{c.opponents} {c.won ? 'clutch won' : 'clutch lost'}
                            </span>
                            <Badge variant="outline" className={`text-[9px] h-3.5 ${c.side === 'CT' ? 'text-blue-400' : 'text-yellow-400'}`}>
                              {c.side}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })()}

            <div className="space-y-0.5">
              <div className="grid grid-cols-[40px_1fr_80px_80px_1fr_60px] gap-2 text-[10px] text-muted-foreground font-medium px-2 pb-1 border-b border-border/30">
                <span>Round</span>
                <span className="text-right text-blue-400">{ctTeamName} Buy</span>
                <span className="text-center">CT $</span>
                <span className="text-center">T $</span>
                <span className="text-yellow-400">{tTeamName} Buy</span>
                <span className="text-right">Result</span>
              </div>

              {displayedRounds.map(round => {
                const ctWon = round.winnerTeam === round.ctTeam;
                const isHalfBreak = round.roundNum === 13;
                return (
                  <div key={round.roundNum}>
                    {isHalfBreak && (
                      <div className="py-1 px-2 text-[10px] text-muted-foreground text-center border-y border-dashed border-border/30 my-1 bg-muted/20">
                        Half Time — Sides Switch
                      </div>
                    )}
                    <div
                      className={`grid grid-cols-[40px_1fr_80px_80px_1fr_60px] gap-2 items-center px-2 py-1 rounded text-xs hover:bg-muted/30 cursor-pointer transition-colors ${expandedRound === round.roundNum ? 'bg-muted/40' : ''}`}
                      onClick={() => setExpandedRound(expandedRound === round.roundNum ? null : round.roundNum)}
                    >
                      <span className="text-muted-foreground font-mono text-[10px] flex items-center gap-0.5">
                        {round.roundNum}
                        {round.clutches.length > 0 && <span className="w-1 h-1 rounded-full bg-purple-400" />}
                      </span>
                      <span className="text-right text-[10px] text-muted-foreground">{formatBuyType(round.ctBuyType)}</span>
                      <span className="text-center text-[10px] text-muted-foreground font-mono">${(round.ctEquipValue / 1000).toFixed(1)}k</span>
                      <span className="text-center text-[10px] text-muted-foreground font-mono">${(round.tEquipValue / 1000).toFixed(1)}k</span>
                      <span className="text-[10px] text-muted-foreground">{formatBuyType(round.tBuyType)}</span>
                      <span className="text-right">
                        <Badge variant="outline" className={`text-[9px] h-4 px-1.5 ${ctWon ? 'text-blue-400 border-blue-400/30' : 'text-yellow-400 border-yellow-400/30'}`}>
                          {ctWon ? 'CT' : 'T'}
                        </Badge>
                      </span>
                    </div>
                  </div>
                );
              })}

              {!showAllRounds && match.rounds.length > 24 && (
                <button
                  onClick={() => setShowAllRounds(true)}
                  className="w-full py-2 text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1 transition-colors"
                >
                  <ChevronDown className="w-3 h-3" /> Show overtime rounds ({match.rounds.length - 24} more)
                </button>
              )}
              {showAllRounds && match.rounds.length > 24 && (
                <button
                  onClick={() => setShowAllRounds(false)}
                  className="w-full py-2 text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1 transition-colors"
                >
                  <ChevronUp className="w-3 h-3" /> Hide overtime rounds
                </button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Economy Progression</CardTitle>
          </CardHeader>
          <CardContent>
            <EconomyChart rounds={match.rounds} ctTeamName={ctTeamName} tTeamName={tTeamName} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
