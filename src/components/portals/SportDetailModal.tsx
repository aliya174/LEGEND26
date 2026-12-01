import { ArrowRight, Users } from 'lucide-react';
import type { SportConfig, SportDefinition } from '../../types/legend';

interface SportDetailModalContentProps {
  sport: SportDefinition;
  config?: SportConfig;
  onExploreTeams: (sportName: string) => void;
}

export function SportDetailModalContent({
  sport,
  config,
  onExploreTeams,
}: SportDetailModalContentProps) {
  const minSize = config?.minSize ?? sport.defaultMinSize;
  const maxSize = config?.maxSize ?? sport.defaultMaxSize;
  const isOpen = config?.enabled !== false;

  return (
    <>
      <div
        className="sport-modal-visual"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(9,10,8,.28), rgba(9,10,8,.88)), url('${sport.image}')`,
        }}
      >
        <span className="sport-modal-badge">{sport.group}</span>
        <span>LEGEND'26 / {sport.name.toUpperCase()}</span>
      </div>
      <p className="sport-modal-copy">
        {sport.description} Open to eligible RIT students. Current configurable squad size:{' '}
        <strong>{minSize}</strong> to <strong>{maxSize}</strong> members per team (
        {isOpen ? 'Open for registration' : 'Currently closed'}). Final match formats and fixtures
        will be confirmed by UBA Club, RIT Chennai.
      </p>
      <div className="sport-rule-inline">
        <Users size={16} />
        <span>
          Unlimited teams can register for {sport.name}. Only individual team member limits apply,
          and each student may join one active team across all sports.
        </span>
      </div>
      <button
        type="button"
        className="button button--signal form-submit"
        onClick={() => onExploreTeams(isOpen ? sport.name : '')}
      >
        {isOpen ? `Create or join a ${sport.name} team` : 'Explore open sports & teams'}{' '}
        <ArrowRight size={16} />
      </button>
    </>
  );
}
