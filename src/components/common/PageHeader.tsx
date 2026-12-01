import { Column, Grid, Heading, Icon, Row, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { LinkButton } from './LinkButton';

export function PageHeader({
  title,
  titleSuffix,
  description,
  label,
  icon,
  showBorder = true,
  titleHref,
  children,
}: {
  title: string;
  titleSuffix?: ReactNode;
  description?: string;
  label?: ReactNode;
  icon?: ReactNode;
  showBorder?: boolean;
  titleHref?: string;
  allowEdit?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Grid
      columns={children ? { base: '1fr', md: 'minmax(0, 1fr) auto' } : 'minmax(0, 1fr)'}
      gap="4"
      alignItems="start"
      paddingTop="2"
      paddingBottom="5"
      marginBottom="4"
      border={showBorder ? 'bottom' : undefined}
    >
      <Column gap="2" minWidth="0">
        {label}
        <Row alignItems="center" gap="3" wrap="wrap">
          {icon && (
            <Icon size="md" color="muted">
              {icon}
            </Icon>
          )}
          {title && titleHref ? (
            <LinkButton href={titleHref} variant="quiet">
              <Heading size={{ base: 'lg', md: '2xl', lg: '3xl' }}>{title}</Heading>
            </LinkButton>
          ) : (
            title && <Heading size={{ base: 'lg', md: '2xl', lg: '3xl' }}>{title}</Heading>
          )}
          {titleSuffix && (
            <Row alignItems="center" alignSelf="center" style={{ flexShrink: 0 }}>
              {titleSuffix}
            </Row>
          )}
        </Row>
        {description && (
          <Text color="muted" style={{ maxWidth: '65ch' }}>
            {description}
          </Text>
        )}
      </Column>
      {children && (
        <Row justifyContent={{ base: 'flex-start', md: 'flex-end' }} alignItems="center">
          {children}
        </Row>
      )}
    </Grid>
  );
}
