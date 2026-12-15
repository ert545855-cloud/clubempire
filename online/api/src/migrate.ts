import {readFile} from 'node:fs/promises';
import {pool,tx} from './db.js';
export async function migrate(){
 await tx(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(78124001)');
  await c.query('CREATE SCHEMA IF NOT EXISTS dynasty; CREATE TABLE IF NOT EXISTS dynasty.migrations (version int PRIMARY KEY, applied_at timestamptz DEFAULT now())');
  for(const [version,file] of [[1,'001_foundation.sql'],[2,'002_sports.sql'],[3,'003_advanced.sql'],[4,'004_community.sql'],[5,'005_expansion.sql'],[6,'006_media.sql'],[7,'007_voice.sql'],[8,'008_completion.sql'],[9,'009_ai_league.sql'],[10,'010_facility_news.sql'],[11,'011_dynasty_world.sql'],[12,'012_ai_management.sql'],[13,'013_economic_federation.sql'],[14,'014_loan_integrity.sql'],[15,'015_friendlies.sql'],[16,'016_portrait_jobs.sql'],[17,'017_match_discipline.sql'],[18,'018_human_governance.sql'],[19,'019_staff_and_league_operations.sql'],[20,'020_market_cards_training.sql'],[21,'021_friendly_development.sql'],[22,'022_treasury.sql'],[23,'023_businesses.sql'],[24,'024_estates.sql'],[25,'025_fiscal.sql'],[26,'026_matchday.sql'],[27,'027_unique_squad_names.sql'],[28,'028_squad_depth.sql'],[29,'029_live_match.sql'],[30,'030_youth_academy.sql'],[31,'031_transfer_talks.sql'],[32,'032_friend_leagues.sql'],[33,'033_board_goals.sql'],[34,'034_achievements.sql'],[35,'035_onboarding.sql'],[36,'036_club_identity.sql'],[37,'037_cosmetics.sql'],[38,'038_admin_operations.sql'],[39,'039_live_config.sql'],[40,'040_support.sql'],[41,'041_self_hosted_ota.sql'],[42,'042_pack_studio.sql'],[43,'043_rivalries.sql'],[44,'044_set_pieces.sql'],[45,'045_lifecycle.sql'],[46,'046_personality.sql'],[47,'047_awards.sql'],[48,'048_continental.sql'],[49,'049_alliances.sql'],[50,'050_events_pass.sql'],[51,'051_live_ops.sql']] as const){
   if(!(await c.query('SELECT 1 FROM dynasty.migrations WHERE version=$1',[version])).rowCount){await c.query(await readFile(new URL('../sql/'+file,import.meta.url),'utf8'));await c.query('INSERT INTO dynasty.migrations(version) VALUES($1)',[version])}
  }
 });
}
if(process.argv[1]?.endsWith('migrate.ts')){try{await migrate();console.log('migration ok')}finally{await pool.end()}}
