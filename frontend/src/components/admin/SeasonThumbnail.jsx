import React from 'react';
import { themeVariables } from '../../../../shared/seasonalThemes';
// A small drawing of the store wearing a theme, built from its real colours and artwork.
export default function SeasonThumbnail({ config, className = '' }) {
  return <span aria-hidden="true" className={`season-thumb is-${config.design.corners} ${className}`} data-navigation={config.design.navigation} style={themeVariables(config)}>
    <span className="season-thumb-head"><i /><b /><i /></span>
    <span className="season-thumb-nav"><i /><i /><i /><i /><i /></span>
    <span className="season-thumb-body">
      <span className="season-thumb-banner"><i /><i /></span>
      <span className="season-thumb-cards">{[0, 1, 2, 3].map(key => <span key={key}><i /><b /><em /></span>)}</span>
      <span className="season-thumb-line" />
    </span>
    <span className="season-thumb-foot"><i /><i /><i /></span>
  </span>;
}
